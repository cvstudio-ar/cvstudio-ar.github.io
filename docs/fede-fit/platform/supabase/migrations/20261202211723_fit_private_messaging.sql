
create table public.fit_messages (
  id uuid primary key,
  student_id uuid not null references public.fit_students(id),
  author_id uuid not null references auth.users(id),
  body text not null default '' check(length(body)<=2000),
  attachment_ext text check(attachment_ext in ('jpg','png','webp','mp4','webm','mov','m4a','ogg','wav','mp3','pdf')),
  attachment_label text check(length(attachment_label)<=125),
  attachment_mime text,
  automatic boolean not null default false,
  reply_date date,
  created_at timestamptz not null default clock_timestamp(),
  seen_at timestamptz,
  check (length(body)>0 or attachment_ext is not null),
  check ((attachment_ext is null)=(attachment_label is null) and (attachment_ext is null)=(attachment_mime is null)),
  check (automatic=(reply_date is not null))
);
create index fit_messages_student_history on public.fit_messages(student_id,created_at desc,id);
create index fit_messages_unread on public.fit_messages(student_id,author_id) where seen_at is null;
create unique index fit_messages_auto_daily on public.fit_messages(student_id,reply_date) where automatic;
alter table public.fit_messages enable row level security;
revoke all on public.fit_messages from public,anon,authenticated;
grant select on public.fit_messages to authenticated;

create table public.fit_chat_settings (
  coach_id uuid primary key references public.fit_coaches(user_id),
  days smallint[] not null default '{1,2,3,4,5}' check(cardinality(days) between 1 and 7 and days <@ array[1,2,3,4,5,6,7]::smallint[]),
  available_from time not null default '09:00',
  available_until time not null default '18:00',
  auto_reply text not null default '' check(length(auto_reply)<=600),
  check (available_from<available_until)
);
alter table public.fit_chat_settings enable row level security;
revoke all on public.fit_chat_settings from public,anon,authenticated;
grant select,insert,update on public.fit_chat_settings to authenticated;
create policy fit_chat_settings_owner on public.fit_chat_settings for all to authenticated
using(coach_id=(select auth.uid()) and (select fit_private.staff_access(true)))
with check(coach_id=(select auth.uid()) and (select fit_private.staff_access(true)));

create function fit_private.chat_member(p_student uuid,p_write boolean) returns boolean
language sql stable security definer set search_path='' as $$
  select (select auth.uid()) is not null and (select fit_private.staff_access(p_write)) and exists(
    select 1 from public.fit_students s where s.id=p_student
      and ((s.coach_id=(select auth.uid()) and (not p_write or s.status<>'archived' and s.user_id is not null))
        or (s.user_id=(select auth.uid()) and s.status in ('evaluation','active','paused')))
  )
$$;
revoke all on function fit_private.chat_member(uuid,boolean) from public,anon,authenticated;
grant execute on function fit_private.chat_member(uuid,boolean) to authenticated;
create policy fit_messages_read on public.fit_messages for select to authenticated
using (fit_private.chat_member(student_id,false));

create function fit_private.chat_attachment(p_name text,p_owner text,p_mode text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare pupil uuid; message_id uuid; suffix text; actor text:=auth.uid()::text;
begin
  if actor is null or p_name !~ '^[0-9a-f-]{36}/chat/[0-9a-f-]{36}\.(jpg|png|webp|mp4|webm|mov|m4a|ogg|wav|mp3|pdf)$' then
    return false;
  end if;
  pupil:=split_part(p_name,'/',1)::uuid;
  message_id:=split_part(split_part(p_name,'/',3),'.',1)::uuid;
  suffix:=split_part(p_name,'.',2);
  if not fit_private.chat_member(pupil,p_mode<>'read') then return false; end if;
  if p_mode='read' then
    return p_owner=actor or exists(select 1 from public.fit_messages m
      where m.id=message_id and m.student_id=pupil and m.attachment_ext=suffix);
  end if;
  return p_owner=actor and not exists(select 1 from public.fit_messages m where m.id=message_id);
exception when invalid_text_representation then return false;
end $$;
revoke all on function fit_private.chat_attachment(text,text,text) from public,anon,authenticated;
grant execute on function fit_private.chat_attachment(text,text,text) to authenticated;

create policy fit_chat_attachment_read on storage.objects for select to authenticated
using (bucket_id='fede-fit-progress' and fit_private.chat_attachment(name,owner_id,'read'));
create policy fit_chat_attachment_insert on storage.objects for insert to authenticated
with check (bucket_id='fede-fit-progress' and fit_private.chat_attachment(name,owner_id,'write'));
create policy fit_chat_attachment_update on storage.objects for update to authenticated
using (bucket_id='fede-fit-progress' and fit_private.chat_attachment(name,owner_id,'write'))
with check (bucket_id='fede-fit-progress' and fit_private.chat_attachment(name,owner_id,'write'));
create policy fit_chat_attachment_abort on storage.objects for delete to authenticated
using (bucket_id='fede-fit-progress' and fit_private.chat_attachment(name,owner_id,'write'));

create function fit_private.send_message(p_id uuid,p_student uuid,p_body text,p_suffix text,p_label text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); student public.fit_students; message public.fit_messages; settings public.fit_chat_settings;
  clock_at timestamp:=clock_timestamp() at time zone 'America/Argentina/Buenos_Aires';
  body_trim text:=btrim(coalesce(p_body,'')); mime text; allowed_size integer; file_size integer; recipient uuid;
begin
  if p_id is null or not fit_private.chat_member(p_student,true) then raise exception 'Conversación no disponible.' using errcode='42501'; end if;
  select * into student from public.fit_students where id=p_student for share;
  if not found then raise exception 'Conversación no disponible.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('fit/chat/'||student.id::text,0));
  select * into message from public.fit_messages where id=p_id;
  if found then
    if message.author_id=actor and message.student_id=student.id then return message.id; end if;
    raise exception 'Identificador de mensaje inválido.' using errcode='22023';
  end if;
  if length(body_trim)>2000 or (body_trim='' and p_suffix is null) then raise exception 'Ingresá un mensaje o un archivo válido.'; end if;
  if (select count(*) from public.fit_messages m where m.student_id=student.id and m.author_id=actor
       and m.created_at>now()-interval '1 minute')>=20 then
    raise exception 'Esperá un momento antes de enviar más mensajes.' using errcode='22023';
  end if;

  if p_suffix is not null then
    select o.metadata->>'mimetype',(o.metadata->>'size')::integer into mime,file_size from storage.objects o
      where o.bucket_id='fede-fit-progress' and o.owner_id=actor::text
        and o.name=student.id||'/chat/'||p_id||'.'||p_suffix;
    allowed_size:=case
      when p_suffix in ('jpg','png','webp') and mime in ('image/jpeg','image/png','image/webp') then 1100000
      when p_suffix in ('mp4','webm','mov') and mime in ('video/mp4','video/webm','video/quicktime') then 4800000
      when p_suffix in ('m4a','webm','ogg','wav','mp3') and mime in ('audio/mp4','audio/webm','audio/ogg','audio/wav','audio/mpeg','audio/x-m4a') then 3800000
      when p_suffix='pdf' and mime='application/pdf' then 4200000 else 0 end;
    if mime is null or file_size is null or file_size not between 1 and allowed_size or length(btrim(coalesce(p_label,''))) not between 1 and 125
      then raise exception 'El tipo o tamaño del archivo no está permitido.' using errcode='22023'; end if;
  end if;
  insert into public.fit_messages(id,student_id,author_id,body,attachment_ext,attachment_label,attachment_mime)
    values(p_id,student.id,actor,body_trim,p_suffix,case when p_suffix is not null then btrim(p_label) end,mime);
  recipient:=case when actor=student.coach_id then student.user_id else student.coach_id end;
  if recipient is not null then
    insert into public.fit_notifications(recipient,student_id,message) values(recipient,student.id,'Tenés un mensaje nuevo en tu espacio privado.');
  end if;
  if actor=student.user_id then
    select * into settings from public.fit_chat_settings where coach_id=student.coach_id;
    if found and settings.auto_reply<>'' and (extract(isodow from clock_at)::smallint<>all(settings.days)
      or clock_at::time<settings.available_from or clock_at::time>=settings.available_until) then
      insert into public.fit_messages(id,student_id,author_id,body,automatic,reply_date)
        values(gen_random_uuid(),student.id,student.coach_id,settings.auto_reply,true,clock_at::date)
        on conflict (student_id,reply_date) where automatic do nothing;
    end if;
  end if;
  return p_id;
end $$;

create function fit_private.read_messages(p_student uuid,p_before timestamptz) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not fit_private.chat_member(p_student,false) then raise exception 'Conversación no disponible.' using errcode='42501'; end if;
  update public.fit_messages set seen_at=clock_timestamp()
    where student_id=p_student and author_id is distinct from auth.uid() and seen_at is null and created_at<=p_before;
end $$;

create function public.fit_send_message(p_id uuid,p_student uuid,p_body text,p_suffix text,p_label text) returns uuid
language sql security invoker set search_path='' as $$ select fit_private.send_message(p_id,p_student,p_body,p_suffix,p_label) $$;
create function public.fit_read_messages(p_student uuid,p_before timestamptz) returns void
language sql security invoker set search_path='' as $$ select fit_private.read_messages(p_student,p_before) $$;

revoke all on function fit_private.send_message(uuid,uuid,text,text,text),fit_private.read_messages(uuid,timestamptz),
  public.fit_send_message(uuid,uuid,text,text,text),public.fit_read_messages(uuid,timestamptz) from public,anon,authenticated;
grant execute on function fit_private.send_message(uuid,uuid,text,text,text),fit_private.read_messages(uuid,timestamptz),
  public.fit_send_message(uuid,uuid,text,text,text),public.fit_read_messages(uuid,timestamptz) to authenticated;

alter publication supabase_realtime add table public.fit_messages;

create function public.fit_message_hub() returns table(student_id uuid,last_message_at timestamptz,unread bigint)
language sql stable security invoker set search_path='' as $$
  select m.student_id,max(m.created_at),count(*) filter(where m.seen_at is null and m.author_id<>(select auth.uid()))
  from public.fit_messages m group by m.student_id
$$;
revoke all on function public.fit_message_hub() from public,anon,authenticated;
grant execute on function public.fit_message_hub() to authenticated;
