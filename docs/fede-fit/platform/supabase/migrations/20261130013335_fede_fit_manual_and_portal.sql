begin;

alter table public.fit_students alter column email drop not null;

create function fit_private.create_manual_student(p_name text,p_email text,p_phone text,p_model text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  full_name text:=trim(p_name);
  address text:=nullif(lower(trim(p_email)),'');
  contact text:=trim(coalesce(p_phone,''));
  phone_key text:=regexp_replace(contact,'[^0-9]','','g');
  result uuid;
begin
  if actor is null or not exists(select 1 from public.fit_coaches where user_id=actor) then
    raise exception 'Acceso de entrenador requerido' using errcode='42501';
  end if;
  if full_name is null or length(full_name) not between 1 and 100 or length(contact)>32
    or coalesce(p_model,'') not in ('masculino','femenino')
    or (address is not null and (length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')) then
    raise exception 'Revisá el nombre, el correo, el teléfono y el modelo del expediente.' using errcode='22023';
  end if;
  if address is not null then
    perform pg_advisory_xact_lock(hashtextextended(actor::text||'/'||address,0));
    if exists(select 1 from public.fit_students where coach_id=actor and email=address)
      or exists(select 1 from fit_private.invitations where coach_id=actor and email=address
        and student_id is not null and accepted_at is null and revoked_at is null) then
      raise exception 'Ya existe un expediente para ese correo. Abrilo desde Alumnos.' using errcode='23505';
    end if;
  else
    perform pg_advisory_xact_lock(hashtextextended(actor::text||'/manual/'||lower(full_name)||'/'||phone_key,0));
    if exists(select 1 from public.fit_students
      where coach_id=actor and lower(name)=lower(full_name) and regexp_replace(phone,'[^0-9]','','g')=phone_key) then
      raise exception 'Ya hay un expediente con ese nombre y contacto. Revisalo o agregá un dato para distinguirlos.' using errcode='23505';
    end if;
  end if;
  insert into public.fit_students(coach_id,name,email,phone,model,status)
    values(actor,full_name,address,contact,p_model,'active') returning id into result;
  return result;
end $$;

create or replace function fit_private.create_invite(p_email text,p_phone text,p_days integer) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); address text:=lower(trim(p_email)); token text; target uuid;
begin
  if actor is null or not exists(select 1 from public.fit_coaches where user_id=actor) then
    raise exception 'Acceso de entrenador requerido' using errcode='42501';
  end if;
  if address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or p_days is null or p_days not between 1 and 14 or length(coalesce(p_phone,''))>32 then raise exception 'Invitación inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||'/'||address,0));
  if exists(select 1 from public.fit_students where coach_id=actor and email=address and (user_id is not null or status='archived')) then
    raise exception 'El correo ya tiene un expediente vinculado o archivado.';
  end if;
  if exists(select 1 from fit_private.invitations where coach_id=actor and email=address and received_at is not null and accepted_at is null and revoked_at is null) then
    raise exception 'Ya hay un cuestionario para este correo.';
  end if;
  select id into target from public.fit_students where coach_id=actor and email=address;
  if target is null then
    select student_id into target from fit_private.invitations
    where coach_id=actor and email=address and student_id is not null and accepted_at is null and revoked_at is null
    order by created_at desc limit 1;
  end if;
  update fit_private.invitations set revoked_at=now()
    where coach_id=actor and email=address and accepted_at is null and revoked_at is null;
  token:=encode(extensions.gen_random_bytes(32),'hex');
  insert into fit_private.invitations(coach_id,email,phone,secret_hash,expires_at,student_id)
    values(actor,address,coalesce(p_phone,''),extensions.digest(token,'sha256'),now()+make_interval(days=>p_days),target);
  return token;
end $$;

create function fit_private.invite_existing_student(p_student uuid,p_email text,p_days integer) returns text
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  address text:=lower(trim(p_email));
  target public.fit_students;
  token text;
begin
  if actor is null or address is null or address='' then raise exception 'Ingresá el correo que usará el alumno.' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||'/'||address,0));
  select * into target from public.fit_students where id=p_student and coach_id=actor for update;
  if not found or target.user_id is not null or target.status='archived' then
    raise exception 'Este expediente no está disponible para invitar.' using errcode='42501';
  end if;
  if target.email is not null and target.email<>address then
    raise exception 'Usá el correo que figura en este expediente.' using errcode='22023';
  end if;
  if exists(select 1 from public.fit_students where coach_id=actor and email=address and id<>p_student)
    or exists(select 1 from fit_private.invitations where coach_id=actor and email=address and student_id is not null
      and student_id<>p_student and accepted_at is null and revoked_at is null and (expires_at>now() or received_at is not null)) then
    raise exception 'Ese correo ya corresponde a otro expediente.' using errcode='23505';
  end if;
  if exists(select 1 from fit_private.invitations where coach_id=actor and student_id=p_student
    and email<>address and accepted_at is null and revoked_at is null and (expires_at>now() or received_at is not null)) then
    raise exception 'Ya existe una invitación con otro correo para este expediente. Revisala en Solicitudes.' using errcode='23505';
  end if;
  token:=fit_private.create_invite(address,target.phone,p_days);
  update fit_private.invitations set student_id=p_student where secret_hash=extensions.digest(token,'sha256');
  return token;
end $$;

create or replace function fit_private.accept_invite(p_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); address text; invitation fit_private.invitations; student public.fit_students;
begin
  if actor is null then raise exception 'Acceso de entrenador requerido' using errcode='42501'; end if;
  select email into address from fit_private.invitations where id=p_id and coach_id=actor;
  if not found then raise exception 'Solicitud no disponible' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||'/'||address,0));
  select * into invitation from fit_private.invitations where id=p_id and coach_id=actor for update;
  if not found or invitation.received_at is null or invitation.revoked_at is not null or invitation.submission_user is null then
    raise exception 'Solicitud no disponible' using errcode='42501';
  end if;
  if invitation.accepted_at is not null then return invitation.student_id; end if;
  if not exists(select 1 from auth.users where id=invitation.submission_user and lower(email)=invitation.email and email_confirmed_at is not null) then
    raise exception 'La cuenta no coincide con el correo de la invitación.';
  end if;

  if invitation.student_id is not null then
    update public.fit_students set user_id=invitation.submission_user,email=invitation.email
    where id=invitation.student_id and coach_id=actor and status<>'archived'
      and (user_id is null or user_id=invitation.submission_user)
      and (email is null or email=invitation.email)
    returning * into student;
  else
    insert into public.fit_students(coach_id,user_id,name,email,phone,model)
    values(actor,invitation.submission_user,trim(invitation.answers#>>'{personal,name}'),invitation.email,
      left(coalesce(nullif(invitation.answers#>>'{personal,phone}',''),invitation.phone),32),invitation.answers#>>'{personal,model}')
    on conflict (coach_id,email) do update set user_id=excluded.user_id
      where public.fit_students.status<>'archived'
        and (public.fit_students.user_id is null or public.fit_students.user_id=excluded.user_id)
    returning * into student;
  end if;
  if not found then raise exception 'El expediente está archivado o ya fue vinculado a otra cuenta.'; end if;
  insert into public.fit_questionnaires(student_id,answers,consent_version,received_at)
    values(student.id,invitation.answers,invitation.consent_version,invitation.received_at);
  update fit_private.invitations set accepted_at=now(),student_id=student.id,answers=null where id=p_id;
  insert into public.fit_notifications(recipient,student_id,message)
    values(student.user_id,student.id,case when student.status='active' then 'Tu portal de FEDE FIT está disponible.' else 'Tu cuestionario está en evaluación.' end);
  return student.id;
end $$;

create or replace function fit_private.invite_inbox() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'email',i.email,'phone',i.phone,'expires_at',i.expires_at,'received_at',i.received_at,'answers',i.answers,
    'student_id',s.id,'student_name',s.name,
    'state',case when i.accepted_at is not null then 'accepted' when i.received_at is not null then 'received'
      when i.revoked_at is not null then 'revoked' when i.expires_at<=now() then 'expired'
      when i.shared_at is not null then 'sent' else 'created' end
  ) order by i.created_at desc),'[]'::jsonb)
  from fit_private.invitations i
  left join public.fit_students s on s.coach_id=i.coach_id and
    ((i.student_id is not null and s.id=i.student_id) or (i.student_id is null and s.email=i.email))
  where i.coach_id=(select auth.uid());
$$;

create function public.fit_create_manual_student(p_name text,p_email text,p_phone text,p_model text) returns uuid
language sql security invoker set search_path='' as $$
  select fit_private.create_manual_student(p_name,p_email,p_phone,p_model)
$$;
create function public.fit_invite_student(p_student uuid,p_email text,p_days integer) returns text
language sql security invoker set search_path='' as $$
  select fit_private.invite_existing_student(p_student,p_email,p_days)
$$;

revoke execute on function fit_private.create_manual_student(text,text,text,text),fit_private.invite_existing_student(uuid,text,integer),
  public.fit_create_manual_student(text,text,text,text),public.fit_invite_student(uuid,text,integer) from public,anon,authenticated;
grant execute on function fit_private.create_manual_student(text,text,text,text),fit_private.invite_existing_student(uuid,text,integer),
  public.fit_create_manual_student(text,text,text,text),public.fit_invite_student(uuid,text,integer) to authenticated;

commit;
