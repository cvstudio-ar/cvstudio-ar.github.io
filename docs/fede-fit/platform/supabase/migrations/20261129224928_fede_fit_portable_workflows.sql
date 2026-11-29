begin;

alter table fit_private.invitations add column shared_at timestamptz;
create or replace function fit_private.invite_inbox() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'email',i.email,'phone',i.phone,'expires_at',i.expires_at,'received_at',i.received_at,'answers',i.answers,
    'state',case when i.accepted_at is not null then 'evaluation' when i.received_at is not null then 'received'
      when i.revoked_at is not null then 'revoked' when i.expires_at<=now() then 'expired'
      when i.shared_at is not null then 'sent' else 'created' end
  ) order by i.created_at desc),'[]'::jsonb)
  from fit_private.invitations i where i.coach_id=(select auth.uid());
$$;

create function fit_private.share_invite(p_token text) returns void
language plpgsql security definer set search_path='' as $$
begin
  update fit_private.invitations set shared_at=coalesce(shared_at,now())
  where coach_id=(select auth.uid()) and secret_hash=extensions.digest(p_token,'sha256') and revoked_at is null
    and received_at is null and expires_at>now();
  if not found then raise exception 'Invitación no disponible' using errcode='42501'; end if;
end $$;

create function fit_private.revoke_invite(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  update fit_private.invitations set revoked_at=now()
  where id=p_id and coach_id=(select auth.uid()) and received_at is null and revoked_at is null;
  if not found then raise exception 'Invitación no disponible' using errcode='42501'; end if;
end $$;

create function fit_private.coach_contact() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('name',c.display_name,'whatsapp',c.whatsapp)
  from public.fit_students s join public.fit_coaches c on c.user_id=s.coach_id
  where s.user_id=(select auth.uid()) and s.status<>'archived';
$$;

create function public.fit_schedule(p_student uuid,p_title text,p_kind text,p_when timestamp,
  p_pattern text,p_count integer,p_reminder boolean,p_notes text) returns integer
language plpgsql security invoker set search_path='' as $$
declare series uuid:=gen_random_uuid(); count_ integer;
begin
  if p_when is null or p_pattern is null or p_pattern not in ('once','weekly','fortnightly','monthly')
    or p_count is null or p_count not between 1 and 24 then raise exception 'Recurrencia inválida'; end if;
  count_:=case when p_pattern='once' then 1 else p_count end;
  insert into public.fit_events(student_id,series_id,title,kind,scheduled_at,reminder,notes)
  select p_student,series,trim(p_title),p_kind,
    (p_when + case p_pattern
      when 'weekly' then make_interval(days => number*7)
      when 'fortnightly' then make_interval(days => number*14)
      when 'monthly' then make_interval(months => number)
      else interval '0' end) at time zone 'America/Argentina/Buenos_Aires',
    coalesce(p_reminder,false),coalesce(p_notes,'')
  from generate_series(0,count_-1) as number;
  return count_;
end $$;

create function fit_private.notify_checkin() returns trigger
language plpgsql security definer set search_path='' as $$
declare coach uuid;
begin
  select coach_id into coach from public.fit_students where id=new.student_id;
  if new.author_id<>coach then
    insert into public.fit_notifications(recipient,student_id,message) values(coach,new.student_id,'Un alumno registró un control.');
  end if;
  return new;
end $$;
create trigger fit_checkin_notification after insert on public.fit_checkins
for each row execute function fit_private.notify_checkin();

create function fit_private.import_student(p_legacy text,p_name text,p_email text,p_phone text,p_model text,p_data jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); address text:=lower(trim(p_email)); result uuid; item jsonb; target_kind text;
begin
  if actor is null or not exists(select 1 from public.fit_coaches where user_id=actor)
    then raise exception 'Acceso de entrenador requerido' using errcode='42501'; end if;
  if address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or length(trim(coalesce(p_legacy,''))) not between 1 and 100 or octet_length(p_data::text)>1000000
    then raise exception 'Perfil local o correo inválido'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||'/'||address,0));
  select id into result from public.fit_students where coach_id=actor and legacy_id=p_legacy;
  if found then return result; end if;
  insert into public.fit_students(coach_id,name,email,phone,model,legacy_id)
    values(actor,trim(p_name),address,left(coalesce(p_phone,''),32),p_model,p_legacy)
    on conflict (coach_id,email) do nothing returning id into result;
  if not found then raise exception 'El correo ya tiene un expediente. Verificá la correspondencia antes de importar.'; end if;
  if jsonb_typeof(p_data->'questionnaire')='object' then
    insert into public.fit_questionnaires(student_id,answers,consent_version)
      values(result,p_data->'questionnaire','legacy-local');
  end if;
  if length(trim(coalesce(p_data->>'notes','')))>0 then
    insert into public.fit_notes(student_id,body) values(result,left(trim(p_data->>'notes'),4000));
  end if;
  for item in select value from jsonb_array_elements(coalesce(p_data->'plans','[]'::jsonb)) loop
    target_kind:=item->>'kind';
    perform fit_private.save_plan(null,0,result,target_kind,left(coalesce(item->>'title','Plan importado'),140),
      current_date,null,'draft',item->'payload');
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_data->'events','[]'::jsonb)) loop
    insert into public.fit_events(student_id,title,kind,scheduled_at,status,notes)
      values(result,left(item->>'title',140),item->>'kind',(item->>'when')::timestamp at time zone 'America/Argentina/Buenos_Aires',item->>'status',left(coalesce(item->>'notes',''),2000));
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_data->'checkins','[]'::jsonb)) loop
    insert into public.fit_checkins(student_id,author_id,recorded_on,weight,waist,adherence,notes)
      values(result,actor,(item->>'date')::date,(item->>'weight')::numeric,(item->>'waist')::numeric,
        (item->>'adherence')::smallint,left(coalesce(item->>'notes',''),2000));
  end loop;
  return result;
end $$;

create function public.fit_share_invite(p_token text) returns void
language sql security invoker set search_path='' as $$ select fit_private.share_invite(p_token) $$;
create function public.fit_revoke_invite(p_id uuid) returns void
language sql security invoker set search_path='' as $$ select fit_private.revoke_invite(p_id) $$;
create function public.fit_coach_contact() returns jsonb
language sql stable security invoker set search_path='' as $$ select fit_private.coach_contact() $$;
create function public.fit_import_student(p_legacy text,p_name text,p_email text,p_phone text,p_model text,p_data jsonb) returns uuid
language sql security invoker set search_path='' as $$ select fit_private.import_student(p_legacy,p_name,p_email,p_phone,p_model,p_data) $$;

revoke execute on function fit_private.share_invite(text),fit_private.revoke_invite(uuid),fit_private.coach_contact(),
  fit_private.notify_checkin(),fit_private.import_student(text,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function fit_private.share_invite(text),fit_private.revoke_invite(uuid),fit_private.coach_contact(),
  fit_private.import_student(text,text,text,text,text,jsonb) to authenticated;
revoke execute on function public.fit_share_invite(text),public.fit_revoke_invite(uuid),public.fit_coach_contact(),
  public.fit_import_student(text,text,text,text,text,jsonb),public.fit_schedule(uuid,text,text,timestamp,text,integer,boolean,text) from public,anon,authenticated;
grant execute on function public.fit_share_invite(text),public.fit_revoke_invite(uuid),public.fit_coach_contact(),
  public.fit_import_student(text,text,text,text,text,jsonb),public.fit_schedule(uuid,text,text,timestamp,text,integer,boolean,text) to authenticated;

commit;
