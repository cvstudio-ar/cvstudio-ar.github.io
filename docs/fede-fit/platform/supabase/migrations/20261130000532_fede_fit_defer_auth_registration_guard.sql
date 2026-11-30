begin;
-- Auth writes administrator-supplied app_metadata after inserting the account.
create or replace function fit_private.guard_auth_registration() returns trigger
language plpgsql set search_path='' as $$
declare metadata jsonb;
begin
  select u.raw_app_meta_data into metadata from auth.users u where u.id=new.id;
  if metadata @> '{"fit_invited":true}'::jsonb
    or metadata @> '{"fit_coach_bootstrap":true}'::jsonb then
    return null;
  end if;
  raise exception 'FEDE FIT requiere una invitación o un alta administrativa'
    using errcode='42501';
end;
$$;
drop trigger fit_guard_auth_registration on auth.users;
create constraint trigger fit_guard_auth_registration after insert on auth.users
deferrable initially deferred for each row execute function fit_private.guard_auth_registration();
commit;
