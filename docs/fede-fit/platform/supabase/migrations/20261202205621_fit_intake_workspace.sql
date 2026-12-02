alter table fit_private.invitations add column registered_at timestamptz;

CREATE OR REPLACE FUNCTION fit_private.invite_inbox()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'email',i.email,'phone',i.phone,'created_at',i.created_at,'shared_at',i.shared_at,'registered_at',i.registered_at,'expires_at',i.expires_at,
    'received_at',i.received_at,'accepted_at',i.accepted_at,'revoked_at',i.revoked_at,'answers',i.answers,
    'student_id',s.id,'student_name',s.name,'commercial_quote',i.commercial_quote,
    'state',case when i.accepted_at is not null then 'accepted' when i.received_at is not null then 'received'
      when i.revoked_at is not null then 'revoked' when i.expires_at<=now() then 'expired'
      when i.registered_at is not null then 'questionnaire_pending'
      when i.shared_at is not null then 'sent' else 'created' end
  ) order by i.created_at desc),'[]'::jsonb)
  from fit_private.invitations i
  left join public.fit_students s on s.coach_id=i.coach_id and
    ((i.student_id is not null and s.id=i.student_id) or (i.student_id is null and s.email=i.email))
  where i.coach_id=(select auth.uid()) and fit_private.staff_access(false)
$function$;

create function public.fit_add_student(p_name text,p_email text,p_phone text,p_model text,p_offer uuid,p_days integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item uuid; invite text;
begin
  item:=public.fit_create_manual_student(p_name,p_email,p_phone,p_model);
  if p_offer is not null then
    perform public.fit_commerce_select(p_offer,null,item,null,0);
  end if;
  if p_days is not null then
    invite:=public.fit_invite_student(item,p_email,p_days);
  end if;
  return jsonb_build_object('student_id',item,'token',invite);
end
$$;

create function fit_private.mark_intake_open(p_token text) returns void
language plpgsql security definer set search_path='' as $$
declare changed fit_private.invitations;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' or not fit_private.staff_access(true) then return; end if;
  update fit_private.invitations i
    set registered_at=clock_timestamp()
    from auth.users u
    where u.id=(select auth.uid()) and u.email_confirmed_at is not null and lower(u.email)=i.email
      and i.secret_hash=extensions.digest(p_token,'sha256')
      and i.registered_at is null and i.received_at is null and i.accepted_at is null and i.revoked_at is null
      and i.expires_at>now()
    returning i.* into changed;
  if found then
    insert into public.fit_notifications(recipient,student_id,message)
    values(changed.coach_id,changed.student_id,'Un alumno activó su acceso y tiene el cuestionario inicial pendiente.');
  end if;
end
$$;

create function public.fit_mark_intake_open(p_token text) returns void
language sql security invoker set search_path='' as $$ select fit_private.mark_intake_open(p_token) $$;

revoke all on function public.fit_add_student(text,text,text,text,uuid,integer),
  fit_private.mark_intake_open(text),public.fit_mark_intake_open(text) from public,anon,authenticated;
grant execute on function public.fit_add_student(text,text,text,text,uuid,integer),
  fit_private.mark_intake_open(text),public.fit_mark_intake_open(text) to authenticated;
