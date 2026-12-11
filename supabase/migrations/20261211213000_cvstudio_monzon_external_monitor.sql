begin;

-- Keep the Master deployment checks and admit only the verified Monzón routes.
-- Do not turn editable project URLs into arbitrary HTTP targets.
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
$$;

insert into cvstudio_brand_private.demo_monitor(project_id, endpoint)
select project_id, endpoint
from cvstudio_brand_private.demo_monitor_active()
where slug = 'monzon-cortinas-metalicas'
on conflict do nothing;

commit;
