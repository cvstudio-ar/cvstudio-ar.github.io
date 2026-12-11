create or replace function cvstudio_brand_private.demo_monitor_active() returns table (
  project_id uuid, name text, slug text, endpoint text, url text
) language sql stable set search_path = '' as $$
  select d.id, d.name, d.slug, e.endpoint, d.public_url || e.suffix
  from public.cvstudio_developments d
  cross join (values ('public', ''), ('admin', 'admin/')) as e(endpoint, suffix)
  where d.demo_actions_run is not null
    and d.publish_status = 'publicado'
    and d.public_url = 'https://cvstudio.com.ar/demos/' || d.slug || '/'
    and d.admin_url = d.public_url || 'admin/'

  union all

  select d.id, d.name, d.slug, e.endpoint, e.url
  from public.cvstudio_developments d
  cross join (values
    ('public', 'https://cortinasmetalicasmonzon.com.ar/'),
    ('admin', 'https://cortinasmetalicasmonzon.com.ar/gestion/')
  ) as e(endpoint, url)
  where d.slug = 'monzon-cortinas-metalicas'
    and d.publish_status = 'publicado'
    and d.commercial_status = 'contratado'
    and d.public_url = 'https://cortinasmetalicasmonzon.com.ar/'
    and d.admin_url = 'https://cortinasmetalicasmonzon.com.ar/gestion/'
    and (e.endpoint='admin' or not exists(
      select 1 from public.cvstudio_web_targets t where t.id=d.client_target_id and t.site_url=e.url
        and t.enabled and t.archived_at is null and not t.commercial_demo
    ))
$$;

create or replace function cvstudio_brand_private.demo_monitor_status(target uuid) returns jsonb
language plpgsql stable security definer set search_path=''
as $$
begin
  if cvstudio_brand_private.is_owner() is not true then raise insufficient_privilege; end if;
  return (
    with client_portada as (
      select t.last_web,t.next_web
      from public.cvstudio_developments d
      join public.cvstudio_web_targets t on t.id=d.client_target_id
      where d.id=target and d.slug='monzon-cortinas-metalicas' and t.site_url=d.public_url
        and t.enabled and t.archived_at is null and not t.commercial_demo
        and d.publish_status='publicado' and d.commercial_status='contratado'
    ), endpoints as (
      select m.endpoint,m.status,m.checked_at,m.http_code,m.tls_valid,m.response_ms,m.next_at,'master'::text source
      from cvstudio_brand_private.demo_monitor m
      where m.project_id=target and (m.endpoint<>'public' or not exists(select 1 from client_portada))
      union all
      select 'public',coalesce(last_web->>'state','pending'),(last_web->>'checkedAt')::timestamptz,
        (last_web#>>'{apex,http}')::int,(last_web#>>'{apex,tls,valid}')::boolean,
        (last_web#>>'{apex,ms}')::int,next_web,'clientes'
      from client_portada
    )
    select jsonb_build_object(
    'active',exists(select 1 from cvstudio_brand_private.demo_monitor_active() where project_id=target),
    'endpoints',coalesce((select jsonb_agg(jsonb_build_object(
      'endpoint',m.endpoint,'status',m.status,'checked_at',m.checked_at,'http_code',m.http_code,
      'tls_valid',m.tls_valid,'response_ms',m.response_ms,'next_at',m.next_at,'source',m.source
    ) order by m.endpoint desc) from endpoints m),'[]'::jsonb),
    'incidents',coalesce((select jsonb_agg(to_jsonb(i) order by i.started_at desc) from (
      select endpoint,started_at,ended_at,http_code,tls_valid from cvstudio_brand_private.demo_monitor_incident
      where project_id=target order by started_at desc limit 20
    ) i),'[]'::jsonb))
  );
end
$$;
