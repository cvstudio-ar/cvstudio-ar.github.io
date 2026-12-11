create function public.cvstudio_master_verify_sealed_admin(slug_value text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',d.id,'skip',not t.commercial_demo,'sealed',case when t.commercial_demo then c.sealed end)
  from public.cvstudio_developments d
  join public.cvstudio_web_targets t on t.id=d.client_target_id and t.id=d.id
  join cvstudio_brand_private.client_credentials c on c.target_id=t.id and c.id=d.id
  where d.slug=slug_value and d.demo_actions_run is not null and d.archived_at is null
    and d.publish_status='publicado' and d.public_url='https://cvstudio.com.ar/demos/'||d.slug||'/'
    and t.site_url=d.public_url and t.archived_at is null
$$;
revoke all on function public.cvstudio_master_verify_sealed_admin(text) from public,anon,authenticated;
grant execute on function public.cvstudio_master_verify_sealed_admin(text) to service_role;
