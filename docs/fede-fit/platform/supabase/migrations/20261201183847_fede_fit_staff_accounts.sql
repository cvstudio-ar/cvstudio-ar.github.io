begin;

create table public.fit_staff (
  user_id uuid primary key references public.fit_coaches(user_id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9_.-]{2,31}$'),
  role text not null check (role in ('admin','coach','viewer')),
  enabled boolean not null default false,
  must_change boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index fit_one_principal on public.fit_staff(role) where role='admin';
alter table public.fit_staff enable row level security;
revoke all on public.fit_staff from public,anon,authenticated;
grant select,insert,update,delete on public.fit_staff to service_role;

create function fit_private.staff_access(p_write boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((
   select s.enabled and s.archived_at is null and not s.must_change and (not p_write or s.role<>'viewer')
     and exists(select 1 from auth.sessions x where x.id=nullif(auth.jwt()->>'session_id','')::uuid
       and x.user_id=s.user_id and (x.not_after is null or x.not_after>now()))
   from public.fit_staff s where s.user_id=(select auth.uid())
 ),true);
$$;
revoke all on function fit_private.staff_access(boolean) from public,anon;
grant execute on function fit_private.staff_access(boolean) to authenticated;

create function fit_private.staff_state() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('role',s.role,'username',s.username,'enabled',s.enabled and s.archived_at is null,
   'must_change',s.must_change,'allowed',fit_private.staff_access(false))
 from public.fit_staff s where s.user_id=(select auth.uid());
$$;
create function public.fit_staff_state() returns jsonb
language sql stable security invoker set search_path='' as $$
 select fit_private.staff_state();
$$;
revoke all on function fit_private.staff_state(),public.fit_staff_state() from public,anon;
grant execute on function fit_private.staff_state(),public.fit_staff_state() to authenticated;

create function public.fit_staff_identity(p_username text) returns text
language sql stable security definer set search_path='' as $$
 select u.email from public.fit_staff s join auth.users u on u.id=s.user_id
 where s.username=p_username and s.enabled and s.archived_at is null;
$$;

create function public.fit_staff_session(p_user uuid,p_session uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions where id=p_session and user_id=p_user and (not_after is null or not_after>now()));
$$;

create function public.fit_staff_revoke(p_user uuid) returns void
language sql security definer set search_path='' as $$
 delete from auth.sessions where user_id=p_user;
$$;
revoke all on function public.fit_staff_identity(text),public.fit_staff_session(uuid,uuid),public.fit_staff_revoke(uuid)
  from public,anon,authenticated;
grant execute on function public.fit_staff_identity(text),public.fit_staff_session(uuid,uuid),public.fit_staff_revoke(uuid) to service_role;

create function public.fit_staff_list() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',s.user_id,'username',s.username,'name',c.display_name,
   'email',u.email,'role',s.role,'enabled',s.enabled,'must_change',s.must_change,
   'archived_at',s.archived_at,'created_at',u.created_at,'last_access',u.last_sign_in_at)
   order by s.created_at desc),'[]'::jsonb)
 from public.fit_staff s join auth.users u on u.id=s.user_id join public.fit_coaches c on c.user_id=s.user_id;
$$;
revoke all on function public.fit_staff_list() from public,anon,authenticated;
grant execute on function public.fit_staff_list() to service_role;

do $$
declare table_name text;
begin
  foreach table_name in array array['fit_coaches','fit_students','fit_questionnaires','fit_notes','fit_plans',
    'fit_events','fit_checkins','fit_notifications'] loop
    execute format('create policy fit_staff_state_read on public.%I as restrictive for select to authenticated using ((select fit_private.staff_access(false)))',table_name);
    execute format('create policy fit_staff_state_insert on public.%I as restrictive for insert to authenticated with check ((select fit_private.staff_access(true)))',table_name);
    execute format('create policy fit_staff_state_update on public.%I as restrictive for update to authenticated using ((select fit_private.staff_access(true))) with check ((select fit_private.staff_access(true)))',table_name);
    execute format('create policy fit_staff_state_delete on public.%I as restrictive for delete to authenticated using ((select fit_private.staff_access(true)))',table_name);
  end loop;
end $$;

create policy fit_staff_photo_read on storage.objects as restrictive for select to authenticated
using(bucket_id<>'fede-fit-progress' or (select fit_private.staff_access(false)));
create policy fit_staff_photo_insert on storage.objects as restrictive for insert to authenticated
with check(bucket_id<>'fede-fit-progress' or (select fit_private.staff_access(true)));
create policy fit_staff_photo_delete on storage.objects as restrictive for delete to authenticated
using(bucket_id<>'fede-fit-progress' or (select fit_private.staff_access(true)));

-- Coach RPCs execute with elevated database privileges and must run the same gate explicitly.
do $$
declare
  item record;
  original text;
  guarded text;
begin
  for item in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='fit_private' and p.proname in
      ('create_manual_student','create_invite','invite_existing_student','accept_invite','save_plan',
       'share_invite','revoke_invite','import_student','submit_invite')
  loop
    original:=pg_get_functiondef(item.oid);
    guarded:=regexp_replace(original,E'\nbegin\\s*\n',
      E'\nbegin\n  if not fit_private.staff_access(true) then raise exception ''Tu acceso no permite modificar este espacio.'' using errcode=''42501''; end if;\n','i');
    if guarded=original then raise exception 'No se encontró el inicio de la función %',item.oid::regprocedure; end if;
    execute guarded;
  end loop;
end $$;

create or replace function public.fit_invite_inbox() returns jsonb
language sql stable security invoker set search_path='' as $$
 select case when fit_private.staff_access(false) then fit_private.invite_inbox() else '[]'::jsonb end;
$$;

commit;
