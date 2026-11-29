begin;

create extension if not exists pgcrypto with schema extensions;
create schema fit_private;
revoke all on schema fit_private from public;
grant usage on schema fit_private to authenticated;

create table public.fit_coaches (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 100),
  whatsapp text not null default '' check (whatsapp = '' or whatsapp ~ '^[0-9]{8,15}$')
);

create table public.fit_students (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.fit_coaches(user_id),
  user_id uuid unique references auth.users(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 100),
  email text not null check (length(email) between 3 and 254 and email=lower(trim(email))),
  phone text not null default '' check (length(phone) <= 32),
  model text not null default 'masculino' check (model in ('masculino','femenino')),
  status text not null default 'evaluation' check (status in ('evaluation','active','paused','archived')),
  allow_checkins boolean not null default false,
  photo_consent boolean not null default false,
  legacy_id text check (legacy_id is null or length(legacy_id) <= 100),
  created_at timestamptz not null default now(),
  unique (coach_id,email),
  unique (coach_id,legacy_id)
);

create table fit_private.invitations (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.fit_coaches(user_id),
  email text not null,
  phone text not null default '',
  secret_hash bytea not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  received_at timestamptz,
  accepted_at timestamptz,
  submission_user uuid references auth.users(id) on delete set null,
  answers jsonb,
  consent_version text,
  student_id uuid references public.fit_students(id)
);
create unique index fit_invitations_pending_email on fit_private.invitations(coach_id,email)
where revoked_at is null and accepted_at is null;

create table public.fit_questionnaires (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.fit_students(id),
  answers jsonb not null check (jsonb_typeof(answers)='object' and octet_length(answers::text)<=24000),
  consent_version text not null,
  received_at timestamptz not null default now()
);
create index fit_questionnaires_student on public.fit_questionnaires(student_id,received_at desc);

create table public.fit_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.fit_students(id),
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index fit_notes_student on public.fit_notes(student_id,created_at desc);

create table public.fit_plans (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null,
  revision integer not null check (revision > 0),
  coach_id uuid not null references public.fit_coaches(user_id),
  student_id uuid references public.fit_students(id),
  kind text not null check (kind in ('training','nutrition','supplements')),
  status text not null check (status in ('assigned','draft','suspended','template')),
  title text not null check (length(trim(title)) between 1 and 140),
  starts_on date not null,
  ends_on date check (ends_on >= starts_on),
  payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=180000),
  created_at timestamptz not null default now(),
  unique(series_id, revision),
  check ((status='template') = (student_id is null))
);
create index fit_plans_student on public.fit_plans(student_id,starts_on desc);
create index fit_plans_coach on public.fit_plans(coach_id,created_at desc);

create table public.fit_events (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.fit_students(id),
  series_id uuid,
  title text not null check (length(trim(title)) between 1 and 140),
  kind text not null check (kind in ('training','checkin','measurement','plan','nutrition','supplements')),
  scheduled_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','done','cancelled')),
  reminder boolean not null default false,
  notes text not null default '' check (length(notes)<=2000)
);
create index fit_events_student on public.fit_events(student_id,scheduled_at);

create table public.fit_checkins (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.fit_students(id),
  author_id uuid not null default auth.uid() references auth.users(id),
  recorded_on date not null default current_date,
  weight numeric(5,2) check (weight between 20 and 350),
  waist numeric(5,2) check (waist between 30 and 300),
  adherence smallint check (adherence between 0 and 100),
  notes text not null default '' check (length(notes)<=2000),
  created_at timestamptz not null default now(),
  check(weight is not null or waist is not null or adherence is not null or length(trim(notes))>0)
);
create index fit_checkins_student on public.fit_checkins(student_id,recorded_on desc);
create index fit_checkins_author on public.fit_checkins(author_id);

create table public.fit_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null references auth.users(id) on delete cascade,
  student_id uuid references public.fit_students(id),
  message text not null check (length(message) <= 240),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index fit_notifications_recipient on public.fit_notifications(recipient,created_at desc);

alter table public.fit_coaches enable row level security;
alter table public.fit_students enable row level security;
alter table fit_private.invitations enable row level security;
alter table public.fit_questionnaires enable row level security;
alter table public.fit_notes enable row level security;
alter table public.fit_plans enable row level security;
alter table public.fit_events enable row level security;
alter table public.fit_checkins enable row level security;
alter table public.fit_notifications enable row level security;

revoke all on public.fit_coaches,public.fit_students,public.fit_questionnaires,public.fit_notes,
  public.fit_plans,public.fit_events,public.fit_checkins,public.fit_notifications from public,anon,authenticated;
grant select on public.fit_coaches,public.fit_students,public.fit_questionnaires,public.fit_notes,
  public.fit_plans,public.fit_events,public.fit_checkins,public.fit_notifications to authenticated;
grant update (name,phone,model,status,allow_checkins,photo_consent) on public.fit_students to authenticated;
grant insert on public.fit_notes,public.fit_events,public.fit_checkins to authenticated;
grant update (title,kind,scheduled_at,status,reminder,notes) on public.fit_events to authenticated;
grant update (read_at) on public.fit_notifications to authenticated;

create policy fit_coach_self on public.fit_coaches for select to authenticated using(user_id=(select auth.uid()));
create policy fit_student_visible on public.fit_students for select to authenticated
using(coach_id=(select auth.uid()) or (user_id=(select auth.uid()) and status<>'archived'));
create policy fit_student_edit on public.fit_students for update to authenticated
using(coach_id=(select auth.uid())) with check(coach_id=(select auth.uid()));

create policy fit_questionnaire_visible on public.fit_questionnaires for select to authenticated
using(exists(select 1 from public.fit_students s where s.id=student_id));
create policy fit_notes_coach on public.fit_notes for select to authenticated
using(exists(select 1 from public.fit_students s where s.id=student_id and s.coach_id=(select auth.uid())));
create policy fit_notes_create on public.fit_notes for insert to authenticated
with check(exists(select 1 from public.fit_students s where s.id=student_id and s.coach_id=(select auth.uid())));

create policy fit_plan_visible on public.fit_plans for select to authenticated
using(coach_id=(select auth.uid()) or (status in ('assigned','suspended') and exists(
  select 1 from public.fit_students s where s.id=student_id and s.user_id=(select auth.uid()) and s.status in ('active','paused')
)));
create policy fit_event_visible on public.fit_events for select to authenticated
using(exists(select 1 from public.fit_students s where s.id=student_id and (s.coach_id=(select auth.uid()) or s.status in ('active','paused'))));
create policy fit_event_create on public.fit_events for insert to authenticated
with check(exists(select 1 from public.fit_students s where s.id=student_id and s.coach_id=(select auth.uid()) and s.status<>'archived'));
create policy fit_event_edit on public.fit_events for update to authenticated
using(exists(select 1 from public.fit_students s where s.id=student_id and s.coach_id=(select auth.uid())))
with check(exists(select 1 from public.fit_students s where s.id=student_id and s.coach_id=(select auth.uid())));

create policy fit_checkin_visible on public.fit_checkins for select to authenticated
using(exists(select 1 from public.fit_students s where s.id=student_id and (s.coach_id=(select auth.uid()) or s.status in ('active','paused'))));
create policy fit_checkin_create on public.fit_checkins for insert to authenticated
with check(author_id=(select auth.uid()) and recorded_on<=current_date and exists(
  select 1 from public.fit_students s where s.id=student_id and (
    s.coach_id=(select auth.uid()) and s.status<>'archived' or
    s.user_id=(select auth.uid()) and s.status='active' and s.allow_checkins
  )
));
create policy fit_notification_read on public.fit_notifications for select to authenticated
using(recipient=(select auth.uid()) and (student_id is null or exists(select 1 from public.fit_students s where s.id=student_id)));
create policy fit_notification_mark on public.fit_notifications for update to authenticated
using(recipient=(select auth.uid())) with check(recipient=(select auth.uid()));

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values('fede-fit-progress','fede-fit-progress',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy fit_photo_read on storage.objects for select to authenticated
using(bucket_id='fede-fit-progress' and exists(
  select 1 from public.fit_students s where s.id::text=(storage.foldername(name))[1] and s.photo_consent
));
create policy fit_photo_upload on storage.objects for insert to authenticated
with check(bucket_id='fede-fit-progress' and array_length(storage.foldername(name),1)=1 and exists(
  select 1 from public.fit_students s where s.id::text=(storage.foldername(name))[1] and s.photo_consent and s.status='active'
    and (s.coach_id=(select auth.uid()) or (s.user_id=(select auth.uid()) and s.allow_checkins))
));
create policy fit_photo_delete on storage.objects for delete to authenticated
using(bucket_id='fede-fit-progress' and exists(
  select 1 from public.fit_students s where s.id::text=(storage.foldername(name))[1] and
  (s.coach_id=(select auth.uid()) or (s.user_id=(select auth.uid()) and owner_id=(select auth.uid())::text))
));

create function fit_private.create_invite(p_email text,p_phone text,p_days integer) returns text
language plpgsql security definer set search_path = '' as $$
declare actor uuid:=auth.uid(); address text:=lower(trim(p_email)); token text;
begin
  if actor is null or not exists(select 1 from public.fit_coaches where user_id=actor) then raise exception 'Acceso de entrenador requerido' using errcode='42501'; end if;
  if address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or p_days is null or p_days not between 1 and 14 or length(coalesce(p_phone,''))>32 then raise exception 'Invitación inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||'/'||address,0));
  if exists(select 1 from public.fit_students where coach_id=actor and email=address and user_id is not null) then raise exception 'El correo ya tiene un perfil vinculado'; end if;
  if exists(select 1 from fit_private.invitations where coach_id=actor and email=address and received_at is not null and accepted_at is null and revoked_at is null)
    then raise exception 'Ya hay un cuestionario para esta dirección'; end if;
  update fit_private.invitations set revoked_at=now()
    where coach_id=actor and email=address and accepted_at is null and revoked_at is null;
  token:=encode(extensions.gen_random_bytes(32),'hex');
  insert into fit_private.invitations(coach_id,email,phone,secret_hash,expires_at)
    values(actor,address,coalesce(p_phone,''),extensions.digest(token,'sha256'),now()+make_interval(days=>p_days));
  return token;
end $$;

create function fit_private.submit_invite(p_token text,p_answers jsonb,p_consent boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid:=auth.uid(); address text; invitation fit_private.invitations; full_name text:=trim(p_answers#>>'{personal,name}');
begin
  if actor is null or p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'Invitación inválida o vencida' using errcode='42501'; end if;
  select lower(email) into address from auth.users where id=actor and email_confirmed_at is not null;
  select * into invitation from fit_private.invitations where secret_hash=extensions.digest(p_token,'sha256') for update;
  if not found or address is distinct from invitation.email or invitation.expires_at<=now()
    or invitation.revoked_at is not null or invitation.received_at is not null then
    raise exception 'Invitación inválida, utilizada o vencida' using errcode='42501';
  end if;
  if p_consent is distinct from true or full_name is null or length(full_name) not between 1 and 100
    or coalesce(p_answers#>>'{personal,model}','') not in ('masculino','femenino')
    or octet_length(p_answers::text)>24000 or jsonb_typeof(p_answers->'personal') is distinct from 'object'
    or jsonb_typeof(p_answers->'goals') is distinct from 'object' or jsonb_typeof(p_answers->'evaluation') is distinct from 'object'
    or jsonb_typeof(p_answers->'habits') is distinct from 'object' then raise exception 'Cuestionario o consentimiento inválido'; end if;
  update fit_private.invitations set received_at=now(),submission_user=actor,answers=p_answers,consent_version='2026-11-v1' where id=invitation.id;
  insert into public.fit_notifications(recipient,message) values(invitation.coach_id,'Recibiste un cuestionario inicial.');
end $$;

create function fit_private.invite_inbox() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'email',i.email,'phone',i.phone,'expires_at',i.expires_at,'received_at',i.received_at,'answers',i.answers,
    'state',case when i.accepted_at is not null then 'evaluation' when i.received_at is not null then 'received'
      when i.revoked_at is not null then 'revoked' when i.expires_at<=now() then 'expired' else 'sent' end
  ) order by i.created_at desc),'[]'::jsonb)
  from fit_private.invitations i where i.coach_id=(select auth.uid());
$$;

create function fit_private.accept_invite(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid:=auth.uid(); invitation fit_private.invitations; student public.fit_students;
begin
  if actor is null then raise exception 'Acceso de entrenador requerido' using errcode='42501'; end if;
  select * into invitation from fit_private.invitations where id=p_id and coach_id=actor for update;
  if not found or invitation.received_at is null or invitation.revoked_at is not null or invitation.submission_user is null
    then raise exception 'Solicitud no disponible' using errcode='42501'; end if;
  if invitation.accepted_at is not null then return invitation.student_id; end if;
  if not exists(select 1 from auth.users where id=invitation.submission_user and lower(email)=invitation.email and email_confirmed_at is not null)
    then raise exception 'La cuenta no coincide con el correo verificado'; end if;
  insert into public.fit_students (coach_id,user_id,name,email,phone,model)
    values(actor,invitation.submission_user,trim(invitation.answers#>>'{personal,name}'),invitation.email,
      left(coalesce(nullif(invitation.answers#>>'{personal,phone}',''),invitation.phone),32),invitation.answers#>>'{personal,model}')
    on conflict (coach_id,email) do update set user_id=excluded.user_id
      where public.fit_students.user_id is null or public.fit_students.user_id=excluded.user_id
    returning * into student;
  if not found then raise exception 'El perfil ya está vinculado a otra cuenta'; end if;
  insert into public.fit_questionnaires(student_id,answers,consent_version,received_at)
    values(student.id,invitation.answers,invitation.consent_version,invitation.received_at);
  update fit_private.invitations set accepted_at=now(),student_id=student.id,answers=null where id=p_id;
  insert into public.fit_notifications(recipient,student_id,message) values(student.user_id,student.id,'Tu cuestionario está en evaluación.');
  return student.id;
end $$;

create function fit_private.save_plan(p_series uuid,p_previous integer,p_student uuid,p_kind text,p_title text,
  p_start date,p_end date,p_mode text,p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid:=auth.uid(); prior public.fit_plans; record_id uuid; root uuid:=coalesce(p_series,gen_random_uuid()); assigned_user uuid;
begin
  if actor is null or not exists(select 1 from public.fit_coaches where user_id=actor) then raise exception 'Acceso de entrenador requerido' using errcode='42501'; end if;
  if p_student is not null then
    select s.user_id into assigned_user from public.fit_students s where s.id=p_student and s.coach_id=actor and s.status<>'archived';
    if not found then raise exception 'Alumno no disponible' using errcode='42501'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(root::text,0));
  select * into prior from public.fit_plans where series_id=root order by revision desc limit 1;
  if p_series is not null and (prior.coach_id is distinct from actor or prior.student_id is distinct from p_student or prior.kind is distinct from p_kind)
    then raise exception 'Plan no disponible' using errcode='42501'; end if;
  if coalesce(prior.revision,0) is distinct from p_previous
    then raise exception 'El plan cambió en otro dispositivo. Volvé a cargarlo.' using errcode='40001'; end if;
  if p_mode='assigned' and p_kind='nutrition' and nullif(trim(p_data->>'professional'),'') is null
    then raise exception 'Registrá el profesional que indicó el plan alimentario'; end if;
  if p_mode='suspended' then p_data:='{}'::jsonb; end if;
  insert into public.fit_plans(series_id,revision,coach_id,student_id,kind,status,title,starts_on,ends_on,payload)
    values(root,p_previous+1,actor,p_student,p_kind,p_mode,trim(p_title),p_start,p_end,p_data) returning id into record_id;
  if assigned_user is not null and p_mode in ('assigned','suspended') then
    insert into public.fit_notifications(recipient,student_id,message)
      values(assigned_user,p_student,case when p_mode='suspended' then 'Se suspendió un plan.' else 'Se actualizó tu planificación.' end);
  end if;
  return record_id;
end $$;

create function public.fit_create_invite(p_email text,p_phone text,p_days integer) returns text
language sql security invoker set search_path='' as $$ select fit_private.create_invite(p_email,p_phone,p_days) $$;
create function public.fit_submit_invite(p_token text,p_answers jsonb,p_consent boolean) returns void
language sql security invoker set search_path='' as $$ select fit_private.submit_invite(p_token,p_answers,p_consent) $$;
create function public.fit_invite_inbox() returns jsonb
language sql stable security invoker set search_path='' as $$ select fit_private.invite_inbox() $$;
create function public.fit_accept_invite(p_id uuid) returns uuid
language sql security invoker set search_path='' as $$ select fit_private.accept_invite(p_id) $$;
create function public.fit_save_plan(p_series uuid,p_previous integer,p_student uuid,p_kind text,p_title text,
  p_start date,p_end date,p_mode text,p_data jsonb) returns uuid
language sql security invoker set search_path='' as $$ select fit_private.save_plan(p_series,p_previous,p_student,p_kind,p_title,p_start,p_end,p_mode,p_data) $$;
revoke execute on all functions in schema fit_private from public,anon;
grant execute on all functions in schema fit_private to authenticated;
revoke execute on function public.fit_create_invite(text,text,integer),public.fit_submit_invite(text,jsonb,boolean),
  public.fit_invite_inbox(),public.fit_accept_invite(uuid),public.fit_save_plan(uuid,integer,uuid,text,text,date,date,text,jsonb) from public,anon;
grant execute on function public.fit_create_invite(text,text,integer),public.fit_submit_invite(text,jsonb,boolean),
  public.fit_invite_inbox(),public.fit_accept_invite(uuid),public.fit_save_plan(uuid,integer,uuid,text,text,date,date,text,jsonb) to authenticated;

commit;
