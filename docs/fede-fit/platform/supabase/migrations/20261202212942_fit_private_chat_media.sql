insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('fede-fit-chat','fede-fit-chat',false,4800000,array[
  'image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime',
  'audio/mp4','audio/webm','audio/ogg','audio/wav','audio/mpeg','audio/x-m4a','application/pdf'
]);

alter table public.fit_messages add column attachment_bucket text not null default 'fede-fit-progress'
  check(attachment_bucket in ('fede-fit-progress','fede-fit-chat'));

create function fit_private.chat_media_access(p_bucket text,p_name text,p_owner text) returns boolean
language sql stable security definer set search_path='' as $$
  select fit_private.chat_attachment(p_name,p_owner,'read') and
    (p_owner=(select auth.uid())::text or exists(select 1 from public.fit_messages m
      where p_bucket=m.attachment_bucket and p_name=m.student_id||'/chat/'||m.id||'.'||m.attachment_ext))
$$;
revoke all on function fit_private.chat_media_access(text,text,text) from public,anon,authenticated;
grant execute on function fit_private.chat_media_access(text,text,text) to authenticated;
alter policy fit_chat_attachment_read on storage.objects
using(bucket_id='fede-fit-progress' and fit_private.chat_media_access(bucket_id,name,owner_id));

create policy fit_chat_media_read on storage.objects for select to authenticated
using(bucket_id='fede-fit-chat' and fit_private.chat_media_access(bucket_id,name,owner_id));
create policy fit_chat_media_insert on storage.objects for insert to authenticated
with check(bucket_id='fede-fit-chat' and fit_private.chat_attachment(name,owner_id,'write'));
create policy fit_chat_media_abort on storage.objects for delete to authenticated
using(bucket_id='fede-fit-chat' and fit_private.chat_attachment(name,owner_id,'write'));

create or replace function fit_private.send_message(p_id uuid,p_student uuid,p_body text,p_suffix text,p_label text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); student public.fit_students; message public.fit_messages; settings public.fit_chat_settings;
  clock_at timestamp:=clock_timestamp() at time zone 'America/Argentina/Buenos_Aires';
  body_trim text:=btrim(coalesce(p_body,'')); mime text; allowed_size integer; file_size integer; recipient uuid; file_bucket text;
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
    select o.metadata->>'mimetype',(o.metadata->>'size')::integer  ,o.bucket_id into mime,file_size,file_bucket from storage.objects o
      where o.bucket_id in ('fede-fit-chat','fede-fit-progress') and o.owner_id=actor::text
        and o.name=student.id||'/chat/'||p_id||'.'||p_suffix
      order by (o.bucket_id='fede-fit-chat') desc limit 1;
    allowed_size:=case
      when p_suffix in ('jpg','png','webp') and mime in ('image/jpeg','image/png','image/webp') then 1100000
      when p_suffix in ('mp4','webm','mov') and mime in ('video/mp4','video/webm','video/quicktime') then 4800000
      when p_suffix in ('m4a','webm','ogg','wav','mp3') and mime in ('audio/mp4','audio/webm','audio/ogg','audio/wav','audio/mpeg','audio/x-m4a') then 3800000
      when p_suffix='pdf' and mime='application/pdf' then 4200000 else 0 end;
    if mime is null or file_size is null or file_size not between 1 and allowed_size or length(btrim(coalesce(p_label,''))) not between 1 and 125
      then raise exception 'El tipo o tamaño del archivo no está permitido.' using errcode='22023'; end if;
  end if;
  insert into public.fit_messages(id,student_id,author_id,body,attachment_ext,attachment_label,attachment_mime,attachment_bucket)
    values(p_id,student.id,actor,body_trim,p_suffix,case when p_suffix is not null then btrim(p_label) end,mime,coalesce(file_bucket,'fede-fit-progress'));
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
