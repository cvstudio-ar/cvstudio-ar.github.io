-- Use separate invitation timestamps and report only the signed-in recipient's intake status.
CREATE OR REPLACE FUNCTION fit_private.create_invite(p_email text, p_phone text, p_days integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); address text:=lower(trim(p_email)); token text; target uuid;
begin
  if not fit_private.staff_access(true) then raise exception 'Tu acceso no permite modificar este espacio.' using errcode='42501'; end if;
  if actor is null or not exists(select 1 from public.fit_coaches where user_id=actor) then
    raise exception 'Acceso de entrenador requerido' using errcode='42501';
  end if;
  if address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or p_days is null or p_days<1 or p_days>date '9999-12-31'-(now() at time zone 'America/Argentina/Buenos_Aires')::date or length(coalesce(p_phone,''))>32 then raise exception 'Invitación inválida'; end if;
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
end $function$;

CREATE OR REPLACE FUNCTION fit_private.invite_inbox()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'email',i.email,'phone',i.phone,'created_at',i.created_at,'shared_at',i.shared_at,'expires_at',i.expires_at,
    'received_at',i.received_at,'accepted_at',i.accepted_at,'revoked_at',i.revoked_at,'answers',i.answers,
    'student_id',s.id,'student_name',s.name,'commercial_quote',i.commercial_quote,
    'state',case when i.accepted_at is not null then 'accepted' when i.received_at is not null then 'received'
      when i.revoked_at is not null then 'revoked' when i.expires_at<=now() then 'expired'
      when i.shared_at is not null then 'sent' else 'created' end
  ) order by i.created_at desc),'[]'::jsonb)
  from fit_private.invitations i
  left join public.fit_students s on s.coach_id=i.coach_id and
    ((i.student_id is not null and s.id=i.student_id) or (i.student_id is null and s.email=i.email))
  where i.coach_id=(select auth.uid()) and fit_private.staff_access(false)
$function$;

create function fit_private.initial_intake_state(p_token text) returns text
language sql stable security definer set search_path='' as $$
  select case
    when i.accepted_at is not null then 'accepted'
    when i.received_at is not null then 'submitted'
    when i.revoked_at is not null or i.expires_at<=now() then 'unavailable'
    else 'pending'
  end
  from fit_private.invitations i
  join auth.users u on u.id=(select auth.uid()) and u.email_confirmed_at is not null
  where p_token ~ '^[a-f0-9]{64}$' and i.secret_hash=extensions.digest(p_token,'sha256')
    and lower(u.email)=i.email and (i.submission_user is null or i.submission_user=u.id)
    and fit_private.staff_access(false)
$$;

create function public.fit_initial_intake_state(p_token text) returns text
language sql stable security invoker set search_path='' as $$
  select fit_private.initial_intake_state(p_token)
$$;

revoke all on function fit_private.initial_intake_state(text), public.fit_initial_intake_state(text) from public, anon, authenticated;
grant execute on function fit_private.initial_intake_state(text), public.fit_initial_intake_state(text) to authenticated;
