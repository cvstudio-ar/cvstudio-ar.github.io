alter table public.cvstudio_web_targets
  add column commercial_demo boolean not null default false,
  add constraint cvstudio_web_target_demo_has_site check (not commercial_demo or site_url is not null);

alter table public.cvstudio_developments
  add column client_target_id uuid unique references public.cvstudio_web_targets(id),
  drop constraint cvstudio_developments_commercial_status_check,
  alter column commercial_status set default 'potencial';

update public.cvstudio_developments
set commercial_status = case commercial_status
  when 'desarrollo' then 'demo_desarrollo'
  when 'independiente' then 'activo'
  else commercial_status end;

alter table public.cvstudio_developments
  add constraint cvstudio_developments_commercial_status_check check (
    commercial_status in ('potencial','demo_desarrollo','demo','aprobacion','presupuesto','contratado','definitivo','activo','no_contratado','archivado')
  ),
  add constraint cvstudio_development_confirmation check (
    commercial_status not in ('contratado','definitivo','activo') or client_target_id is not null
  );

-- Preserve the target ID so monitoring, access records and files stay connected.
do $$
declare target uuid;
begin
  update public.cvstudio_web_targets set commercial_demo=true
  where site_url='https://cvstudio.com.ar/demos/myn-styl/' returning id into strict target;
  update public.cvstudio_developments set commercial_status='aprobacion',client_target_id=target
  where slug='myn-styl' and public_url='https://cvstudio.com.ar/demos/myn-styl/';
  if not found then raise exception 'No se encontró el desarrollo de MyN Styl'; end if;
end $$;

-- The link may be assigned only by the conversion RPC or an administrative migration.
revoke insert,update on public.cvstudio_developments from authenticated;
grant insert (slug,name,logo_url,public_url,admin_url,commercial_status,publish_status,
  repository,hosting,database_name,storage_name,ownership,published_version,deployment_history,backups,notes)
  on public.cvstudio_developments to authenticated;
grant update (slug,name,logo_url,public_url,admin_url,commercial_status,publish_status,
  repository,hosting,database_name,storage_name,ownership,published_version,deployment_history,backups,notes,archived_at)
  on public.cvstudio_developments to authenticated;

create function cvstudio_brand_private.convert_development(target uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  project public.cvstudio_developments%rowtype;
  existing uuid;
  matching uuid[];
  website text;
  public_key text;
  metadata jsonb;
begin
  if not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(470105);
  select * into strict project from public.cvstudio_developments where id=target for update;
  if project.archived_at is not null or project.commercial_status='archivado' then
    raise exception 'Desarchivá el desarrollo antes de confirmar la contratación.';
  end if;
  website:=btrim(project.public_url);
  if website ~ '^https://[a-z0-9.-]+$' then website:=website||'/'; end if;
  if website='' and project.client_target_id is null then
    raise exception 'Guardá primero una URL pública HTTPS autorizada.';
  end if;
  existing:=project.client_target_id;
  if existing is null then
    public_key:=regexp_replace(regexp_replace(website,'^https?://(www\.)?',''),'/+$','');
    select array_agg(id order by id) into matching from public.cvstudio_web_targets
    where site_url is not null and regexp_replace(regexp_replace(site_url,'^https?://(www\.)?',''),'/+$','')=public_key;
    if cardinality(matching)>1 then
      raise exception 'Hay varias fichas para esa URL. Identificá la ficha correcta antes de convertir.';
    end if;
    existing:=matching[1];
  end if;
  if existing is null then
    metadata:=jsonb_strip_nulls(jsonb_build_object('name',left(project.name,120),
      'admin',nullif(project.admin_url,''),'hosting',nullif(left(project.hosting,300),''),
      'repo',case when project.repository ~ '^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?$' then project.repository end));
    existing:=(cvstudio_brand_private.save_web_client(null,jsonb_build_object(
      'site_url',website,'client',metadata,'authorized',true,'enabled',false),'save')->>'id')::uuid;
  end if;
  if exists(select 1 from public.cvstudio_developments where client_target_id=existing and id<>target) then
    raise exception 'La ficha de Clientes ya está vinculada a otro desarrollo.';
  end if;
  update public.cvstudio_web_targets set commercial_demo=false where id=existing;
  update public.cvstudio_developments set client_target_id=existing,commercial_status='contratado' where id=target
    and commercial_status not in ('contratado','definitivo','activo');
  return existing;
end
$$;

create function public.cvstudio_development_convert(target uuid) returns uuid
language sql security invoker set search_path='' as $$
  select cvstudio_brand_private.convert_development(target)
$$;
revoke all on function public.cvstudio_development_convert(uuid),cvstudio_brand_private.convert_development(uuid)
  from public,anon,authenticated;
grant execute on function public.cvstudio_development_convert(uuid),cvstudio_brand_private.convert_development(uuid) to authenticated;

create or replace function public.cvstudio_demo_release_register(
  demo_slug text, demo_name text, source_commit text, worker_version uuid,
  run_id bigint, run_attempt integer, release_commit text
) returns boolean
language plpgsql security invoker set search_path=''
as $$
declare
  route text;
  source_repo text;
  detail text;
  affected integer;
begin
  if demo_slug is null or length(demo_slug)>40 or demo_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
     or coalesce(length(trim(demo_name)),0) not between 1 and 100
     or source_commit is null or source_commit !~ '^[a-f0-9]{40}$'
     or release_commit is null or release_commit !~ '^[a-f0-9]{40}$'
     or worker_version is null or coalesce(run_id,0)<=0 or coalesce(run_attempt,0)<=0 then
    raise invalid_parameter_value;
  end if;
  route := 'https://cvstudio.com.ar/demos/' || demo_slug || '/';
  source_repo := 'https://github.com/cvstudio-ar/cvstudio-demo-' || demo_slug;
  detail := 'https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/' || run_id
    || ' · intento ' || run_attempt || ' · Worker ' || worker_version
    || ' · fuente ' || source_commit || ' · central ' || release_commit;
  insert into public.cvstudio_developments as project (
    slug,name,public_url,admin_url,commercial_status,publish_status,repository,hosting,
    database_name,storage_name,ownership,published_version,deployment_history,demo_actions_run,demo_actions_attempt
  ) values (
    demo_slug,trim(demo_name),route,route||'admin/','demo','publicado',source_repo,'Cloudflare · cvstudio-demos',
    'Sin D1 · sesión de prueba aislada','Assets del Worker; estado de demostración cifrado por sesión',
    'CVStudio Argentina',worker_version::text,detail,run_id,run_attempt
  )
  on conflict (slug) do update set
    publish_status='publicado', published_version=excluded.published_version,
    deployment_history=case when (project.demo_actions_run,project.demo_actions_attempt)=(run_id,run_attempt)
      then project.deployment_history
      else left(detail || chr(10) || project.deployment_history,8000) end,
    demo_actions_run=run_id, demo_actions_attempt=run_attempt
  where project.demo_actions_run is not null
    and project.publish_status<>'retirado' and project.archived_at is null
    and project.repository=source_repo and project.public_url=route
    and (project.demo_actions_run,project.demo_actions_attempt)<=(run_id,run_attempt);
  get diagnostics affected = row_count;
  return affected=1;
end;
$$;

create or replace function cvstudio_brand_private.demo_monitor_active() returns table (
  project_id uuid, name text, slug text, endpoint text, url text
) language sql stable set search_path='' as $$
  select d.id,d.name,d.slug,e.endpoint,d.public_url||e.suffix
  from public.cvstudio_developments d
  cross join (values ('public',''),('admin','admin/')) as e(endpoint,suffix)
  where d.demo_actions_run is not null
    and d.publish_status='publicado'
    and d.public_url='https://cvstudio.com.ar/demos/'||d.slug||'/'
    and d.admin_url=d.public_url||'admin/'
$$;
