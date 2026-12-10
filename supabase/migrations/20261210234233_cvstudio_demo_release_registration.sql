alter table public.cvstudio_developments
  add column demo_actions_run bigint,
  add column demo_actions_attempt integer;

create function public.cvstudio_demo_release_register(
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
  where project.demo_actions_run is not null and project.commercial_status='demo'
    and project.publish_status<>'retirado' and project.archived_at is null
    and project.repository=source_repo and project.public_url=route
    and (project.demo_actions_run,project.demo_actions_attempt)<=(run_id,run_attempt);
  get diagnostics affected = row_count;
  return affected=1;
end;
$$;
revoke all on function public.cvstudio_demo_release_register(text,text,text,uuid,bigint,integer,text) from public,anon,authenticated;
grant execute on function public.cvstudio_demo_release_register(text,text,text,uuid,bigint,integer,text) to service_role;
