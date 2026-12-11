create function public.cvstudio_master_store_demo_admin(
  project_id uuid, deployment_run bigint, envelope jsonb
) returns boolean
language plpgsql security definer set search_path='' as $$
declare
  project public.cvstudio_developments%rowtype;
  operator_id uuid;
begin
  select * into strict project from public.cvstudio_developments where id=project_id for update;
  if project.demo_actions_run is distinct from deployment_run or project.archived_at is not null
    or project.commercial_status in ('contratado','definitivo','activo')
    or project.publish_status<>'publicado' or project.public_url<>'https://cvstudio.com.ar/demos/'||project.slug||'/'
    or project.admin_url<>project.public_url||'admin/'
    or (project.client_target_id is not null and project.client_target_id<>project.id)
    then raise insufficient_privilege; end if;
  select user_id into strict operator_id from cvstudio_brand_private.client_credential_owner;
  if jsonb_typeof(envelope) is distinct from 'object' or envelope->>'kid' !~ '^v[0-9]{1,5}$'
    or coalesce(length(envelope->>'iv'),0)<>16 or coalesce(length(envelope->>'data'),0)<>80 then
    raise invalid_parameter_value;
  end if;
  insert into public.cvstudio_web_targets(id,hostname,site_url,enabled,commercial_demo,client)
  values(project.id,'cvstudio.com.ar',project.public_url,false,true,jsonb_build_object('name',project.name,'admin',project.admin_url))
  on conflict(id) do nothing;
  if not exists(select 1 from public.cvstudio_web_targets where id=project.id
    and commercial_demo and site_url=project.public_url and archived_at is null) then raise insufficient_privilege; end if;
  insert into cvstudio_brand_private.client_credentials(id,target_id,fields,sealed)
  values(project.id,project.id,jsonb_build_object('name','Administración privada · CVStudio Master','category','Panel administrativo',
    'url',project.admin_url,'username','admin','holder','CVStudio'),envelope)
  on conflict(id) do nothing;
  if not found then return false; end if;
  update public.cvstudio_developments set client_target_id=project.id,
    database_name='cvstudio-demo-'||project.slug,storage_name='R2 privado · cvstudio-demo-'||project.slug
  where id=project.id;
  insert into public.cvstudio_brand_log(actor,action,record_id,kind)
  values(operator_id,'Bóveda: alta automatizada de demo',project.id,'client_credential');
  return true;
end
$$;
revoke all on function public.cvstudio_master_store_demo_admin(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.cvstudio_master_store_demo_admin(uuid,bigint,jsonb) to service_role;
