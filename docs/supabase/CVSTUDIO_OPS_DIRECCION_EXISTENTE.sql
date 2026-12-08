-- Autoriza en el Centro a la cuenta existente indicada por Dirección.
-- Ejecutar únicamente contra cvstudio-core. No modifica las políticas RLS.
begin;
set local lock_timeout = '3s';

create table private.cvstudio_ops_directors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table private.cvstudio_ops_directors enable row level security;
revoke all on private.cvstudio_ops_directors from public, anon, authenticated;

do $grant$
declare
  target_user auth.users%rowtype;
  template public.cvstudio_ops_stage_collaborators%rowtype;
  profile_id bigint;
begin
  select * into strict target_user
  from auth.users
  where lower(email) = 'cvstudioargentina@gmail.com'
    and email_confirmed_at is not null
    and coalesce(banned_until <= now(), true)
  for update;

  if coalesce(target_user.raw_app_meta_data->>'role','Director') <> 'Director' then
    raise exception 'La cuenta tiene un rol de aplicación distinto. Revisar antes de continuar.';
  end if;

  lock table public.cvstudio_ops_stage_collaborators in share row exclusive mode;

  if exists (
    select 1 from public.cvstudio_ops_stage_collaborators
    where workspace_id = 'centro-operaciones-prueba'
      and (payload->>'authUserId' = target_user.id::text
           or lower(btrim(payload->>'email')) = lower(target_user.email))
  ) then
    raise exception 'La cuenta ya tiene un perfil. Revisar antes de continuar.';
  end if;

  select * into strict template from public.cvstudio_ops_stage_collaborators
  where workspace_id = 'centro-operaciones-prueba' and lower(payload->>'email') = 'pablexe@cvstudio.com.ar'
    and payload->>'role' = 'Director' and payload->>'status' = 'Activo' and payload->>'authStatus' = 'Activo';

  select coalesce(max(id),0)+1 into profile_id from public.cvstudio_ops_stage_collaborators;
  insert into public.cvstudio_ops_stage_collaborators(id,workspace_id,payload)
  values (profile_id,template.workspace_id,jsonb_build_object(
    'id',profile_id,'authUserId',target_user.id,'email',target_user.email,
    'name','Dirección CVStudio Argentina','role','Director',
    'status','Activo','authStatus','Activo','mustChangePassword',false,
    'permissions',template.payload->'permissions','capabilities',template.payload->'capabilities'
  ));
  insert into private.cvstudio_ops_directors(user_id) values (target_user.id);

  -- El Worker de CVStudio consulta el rol administrativo desde Auth.
  -- Se conserva el resto del metadata y no se tocan credenciales ni roles SQL.
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || '{"role":"Director"}'::jsonb
  where id=target_user.id;
end
$grant$;

create or replace function private.cvstudio_is_owner() returns boolean
language sql stable security definer set search_path to '' as $owner$
  select exists (
    select 1 from auth.users u
    where u.id=(select auth.uid())
      and (
        lower(coalesce(u.email,''))='pablexe@cvstudio.com.ar'
        or (
          u.email_confirmed_at is not null
          and coalesce(u.banned_until <= now(), true)
          and u.raw_app_meta_data->>'role'='Director'
          and exists (
            select 1 from private.cvstudio_ops_directors d
            join public.cvstudio_ops_stage_collaborators p
              on p.payload->>'authUserId'=d.user_id::text
             and lower(p.payload->>'email')=lower(u.email)
            where d.user_id=u.id and p.workspace_id='centro-operaciones-prueba'
              and p.payload->>'role'='Director'
              and p.payload->>'status'='Activo' and p.payload->>'authStatus'='Activo'
          )
        )
      )
  )
$owner$;

create function public.cvstudio_ops_is_director() returns boolean
language sql stable security invoker set search_path to '' as $access$
  select private.cvstudio_is_owner()
$access$;
revoke all on function public.cvstudio_ops_is_director() from public, anon, authenticated;
grant execute on function public.cvstudio_ops_is_director() to authenticated;

commit;
