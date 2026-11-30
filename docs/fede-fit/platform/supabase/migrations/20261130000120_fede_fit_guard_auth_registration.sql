begin;
-- Only the dedicated project's service-side invitation or coach bootstrap may create an account.
create function fit_private.guard_auth_registration() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.raw_app_meta_data @> '{"fit_invited":true}'::jsonb
    or new.raw_app_meta_data @> '{"fit_coach_bootstrap":true}'::jsonb then
    return new;
  end if;
  raise exception 'FEDE FIT requiere una invitación o un alta administrativa'
    using errcode='42501';
end;
$$;
revoke all on function fit_private.guard_auth_registration() from public,anon,authenticated;
create trigger fit_guard_auth_registration before insert on auth.users
for each row execute function fit_private.guard_auth_registration();
commit;
