-- The validated release RPC stays service-only; the role needs no direct access to the catalog.
alter function public.cvstudio_demo_release_register(text,text,text,uuid,bigint,integer,text) security definer;

create function public.cvstudio_master_demo_admin_status(slug_value text, deployment_run bigint)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',d.id,'prepared',exists(
    select 1 from cvstudio_brand_private.client_credentials c
    where c.id=d.id and c.target_id=d.client_target_id
  ))
  from public.cvstudio_developments d
  where d.slug=slug_value and d.demo_actions_run is not null and d.archived_at is null
    and d.public_url='https://cvstudio.com.ar/demos/'||d.slug||'/'
    and (deployment_run is null or d.demo_actions_run=deployment_run)
$$;
revoke all on function public.cvstudio_master_demo_admin_status(text,bigint) from public,anon,authenticated;
grant execute on function public.cvstudio_master_demo_admin_status(text,bigint) to service_role;
