
alter table public.fit_checkins
  add column initial_invitation_id uuid references fit_private.invitations(id),
  add column initial_questionnaire_id uuid references public.fit_questionnaires(id);
alter table public.fit_checkins drop constraint fit_checkin_photo_consent,
  add constraint fit_checkin_photo_consent check (
    case when initial_invitation_id is not null or initial_questionnaire_id is not null then
      photo_consent_at is not null and photo_positions <@ array['frente','dorso','perfil'] and cardinality(photo_positions)<=3
    else
      photo_positions <@ array['frente','dorso','costado','perfil'] and cardinality(photo_positions)<=4
      and (cardinality(photo_positions)=0)=(photo_consent_at is null)
    end
  );
create unique index fit_one_initial_photo_record on public.fit_checkins(student_id)
  where initial_invitation_id is not null or initial_questionnaire_id is not null;

create function fit_private.link_initial_photos() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.fit_checkins set initial_questionnaire_id=new.id
    where student_id=new.student_id and initial_invitation_id is not null and initial_questionnaire_id is null;
  return null;
end $$;
revoke all on function fit_private.link_initial_photos() from public,anon,authenticated;
create trigger fit_link_initial_photos after insert on public.fit_questionnaires
  for each row execute function fit_private.link_initial_photos();

create function fit_private.initial_photo_record(p_student uuid,p_token text,p_consent boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); pupil public.fit_students; invite fit_private.invitations;
  baseline public.fit_checkins; questionnaire uuid;
begin
  if actor is null or not fit_private.staff_access(false) then return null; end if;
  if p_token is not null then
    select i.* into invite from fit_private.invitations i
      where p_token ~ '^[a-f0-9]{64}$' and i.secret_hash=extensions.digest(p_token,'sha256')
        and i.submission_user=actor and i.received_at is not null and i.revoked_at is null;
    if not found then return null; end if;
    p_student:=invite.student_id;
  end if;
  select * into pupil from public.fit_students
    where id=p_student and status in ('active','evaluation','paused')
      and (user_id=actor or (user_id is null and invite.submission_user=actor and invite.student_id=id));
  if not found then return null; end if;
  select id into questionnaire from public.fit_questionnaires
    where student_id=pupil.id order by received_at,id limit 1;
  if questionnaire is null and invite.id is null then return null; end if;

  select * into baseline from public.fit_checkins where student_id=pupil.id
    and (initial_invitation_id is not null or initial_questionnaire_id is not null);
  if not found and p_consent is true and fit_private.staff_access(true) and pupil.status<>'paused' then
    insert into public.fit_checkins(student_id,author_id,recorded_on,photo_consent_at,notes,initial_invitation_id,initial_questionnaire_id)
    values(pupil.id,actor,(now() at time zone 'America/Argentina/Buenos_Aires')::date,clock_timestamp(),'Registro fotográfico inicial',invite.id,questionnaire)
    on conflict (student_id) where initial_invitation_id is not null or initial_questionnaire_id is not null do nothing;
    select * into baseline from public.fit_checkins where student_id=pupil.id
      and (initial_invitation_id is not null or initial_questionnaire_id is not null);
  end if;
  return jsonb_build_object('student',pupil.id,'id',baseline.id,'date',baseline.recorded_on,
    'positions',coalesce(baseline.photo_positions,'{}'::text[]),'editable',pupil.status<>'paused' and fit_private.staff_access(true));
end $$;

create function fit_private.initial_photo_access(p_name text,p_mode text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); row_data public.fit_checkins; pupil public.fit_students; label text; owner_match boolean;
begin
  if actor is null or p_name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/(frente|dorso|perfil)\.jpg$' then return false; end if;
  select * into row_data from public.fit_checkins
    where id=split_part(p_name,'/',2)::uuid and student_id=split_part(p_name,'/',1)::uuid
      and (initial_invitation_id is not null or initial_questionnaire_id is not null) and photo_consent_at is not null;
  if not found then return false; end if;
  select * into pupil from public.fit_students where id=row_data.student_id and status<>'archived';
  if not found or not fit_private.staff_access(false) then return false; end if;
  label:=split_part(split_part(p_name,'/',3),'.',1);
  owner_match:=row_data.author_id=actor and (pupil.user_id=actor or (pupil.user_id is null and exists(
    select 1 from fit_private.invitations i where i.id=row_data.initial_invitation_id
      and i.submission_user=actor and i.received_at is not null and i.revoked_at is null)));
  if p_mode='read' then
    return owner_match or (pupil.coach_id=actor and label=any(row_data.photo_positions));
  end if;
  return coalesce(owner_match,false) and p_mode='write' and pupil.status in ('active','evaluation')
    and fit_private.staff_access(true) and not (label=any(row_data.photo_positions));
exception when invalid_text_representation then return false;
end $$;

create function fit_private.confirm_initial_photo(p_record uuid,p_position text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); item public.fit_checkins; reference text; count_ integer;
begin
  if p_position not in ('frente','dorso','perfil') or p_position is null then raise exception 'Posición inválida.'; end if;
  select * into item from public.fit_checkins where id=p_record and author_id=actor for update;
  if not found then raise exception 'Registro no disponible.' using errcode='42501'; end if;
  reference:=item.student_id||'/'||item.id||'/'||p_position||'.jpg';
  if coalesce(fit_private.initial_photo_access(reference,'read'),false) and p_position=any(item.photo_positions) then return; end if;
  if not coalesce(fit_private.initial_photo_access(reference,'write'),false) or not exists(
    select 1 from storage.objects o where o.bucket_id='fede-fit-progress' and o.name=reference and o.owner_id=actor::text
  ) then raise exception 'No se encontró la fotografía privada.' using errcode='42501'; end if;
  update public.fit_checkins set photo_positions=array_append(photo_positions,p_position) where id=item.id
    returning cardinality(photo_positions) into count_;
  if count_=3 then
    insert into public.fit_notifications(recipient,student_id,message)
      select coach_id,id,'Recibiste las tres fotografías iniciales de un alumno.' from public.fit_students where id=item.student_id;
  end if;
end $$;

create function public.fit_initial_photo_record(p_student uuid,p_token text,p_consent boolean) returns jsonb
language sql security invoker set search_path='' as $$ select fit_private.initial_photo_record(p_student,p_token,p_consent) $$;
create function public.fit_confirm_initial_photo(p_record uuid,p_position text) returns void
language sql security invoker set search_path='' as $$ select fit_private.confirm_initial_photo(p_record,p_position) $$;
revoke all on function fit_private.initial_photo_record(uuid,text,boolean),fit_private.initial_photo_access(text,text),
  fit_private.confirm_initial_photo(uuid,text),public.fit_initial_photo_record(uuid,text,boolean),
  public.fit_confirm_initial_photo(uuid,text) from public,anon,authenticated;
grant execute on function fit_private.initial_photo_record(uuid,text,boolean),fit_private.initial_photo_access(text,text),
  fit_private.confirm_initial_photo(uuid,text),public.fit_initial_photo_record(uuid,text,boolean),
  public.fit_confirm_initial_photo(uuid,text) to authenticated;

create policy fit_initial_photo_read on storage.objects for select to authenticated
using(bucket_id='fede-fit-progress' and fit_private.initial_photo_access(name,'read'));
create policy fit_initial_photo_insert on storage.objects for insert to authenticated
with check(bucket_id='fede-fit-progress' and fit_private.initial_photo_access(name,'write'));
create policy fit_initial_photo_retry on storage.objects for update to authenticated
using(bucket_id='fede-fit-progress' and owner_id=(select auth.uid())::text and fit_private.initial_photo_access(name,'write'))
with check(bucket_id='fede-fit-progress' and owner_id=(select auth.uid())::text and fit_private.initial_photo_access(name,'write'));
