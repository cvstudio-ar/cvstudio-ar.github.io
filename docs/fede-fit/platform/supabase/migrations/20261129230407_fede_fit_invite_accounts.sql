begin;
create function public.fit_can_activate_invite(p_email text,p_token text) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists (
    select 1 from fit_private.invitations i
    where i.email=lower(trim(p_email)) and i.secret_hash=extensions.digest(p_token,'sha256')
      and i.expires_at>now() and i.revoked_at is null and i.received_at is null
  );
$$;
revoke execute on function public.fit_can_activate_invite(text,text) from public,anon,authenticated;
grant usage on schema fit_private to service_role;
grant select (email,secret_hash,expires_at,revoked_at,received_at) on fit_private.invitations to service_role;
grant execute on function public.fit_can_activate_invite(text,text) to service_role;
commit;
