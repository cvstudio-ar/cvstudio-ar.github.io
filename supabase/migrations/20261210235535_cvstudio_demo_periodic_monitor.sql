create table cvstudio_brand_private.demo_monitor (
  project_id uuid not null references public.cvstudio_developments(id) on delete cascade,
  endpoint text not null check (endpoint in ('public','admin')),
  next_at timestamptz not null default now(),
  pending_id bigint,
  pending_at timestamptz,
  checked_at timestamptz,
  http_code integer,
  response_ms integer,
  tls_valid boolean,
  status text not null default 'pending' check (status in ('pending','online','warning','down')),
  failure_streak integer not null default 0 check (failure_streak between 0 and 2),
  primary key(project_id,endpoint)
);
create index demo_monitor_ready on cvstudio_brand_private.demo_monitor(next_at) where pending_id is null;

create table cvstudio_brand_private.demo_monitor_incident (
  id uuid not null default gen_random_uuid() primary key,
  project_id uuid not null,
  endpoint text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  http_code integer,
  tls_valid boolean,
  foreign key(project_id,endpoint) references cvstudio_brand_private.demo_monitor(project_id,endpoint) on delete cascade
);
create unique index demo_monitor_open_incident
  on cvstudio_brand_private.demo_monitor_incident(project_id,endpoint) where ended_at is null;
alter table cvstudio_brand_private.demo_monitor enable row level security;
alter table cvstudio_brand_private.demo_monitor_incident enable row level security;
revoke all on cvstudio_brand_private.demo_monitor,cvstudio_brand_private.demo_monitor_incident from public,anon,authenticated,service_role;

create function cvstudio_brand_private.demo_monitor_active() returns table (
  project_id uuid, name text, slug text, endpoint text, url text
) language sql stable set search_path='' as $$
  select d.id,d.name,d.slug,e.endpoint,d.public_url||e.suffix
  from public.cvstudio_developments d
  cross join (values ('public',''),('admin','admin/')) as e(endpoint,suffix)
  where d.demo_actions_run is not null and d.commercial_status='demo'
    and d.publish_status='publicado' and d.archived_at is null
    and d.public_url='https://cvstudio.com.ar/demos/'||d.slug||'/'
    and d.admin_url=d.public_url||'admin/'
$$;

create function cvstudio_brand_private.demo_monitor_tick() returns void
language plpgsql set search_path=''
as $$
declare
  sampled record;
  due record;
  observed_at timestamptz;
  streak integer;
  new_status text;
  tls boolean;
  incident uuid;
  heading text;
begin
  if not pg_try_advisory_xact_lock(470106) then return; end if;
  insert into cvstudio_brand_private.demo_monitor(project_id,endpoint)
    select project_id,endpoint from cvstudio_brand_private.demo_monitor_active()
    on conflict do nothing;

  for sampled in
    select m.*,a.name,a.slug,r.status_code,r.timed_out,r.error_msg,r.created
    from cvstudio_brand_private.demo_monitor m
    join cvstudio_brand_private.demo_monitor_active() a using(project_id,endpoint)
    left join net._http_response r on r.id=m.pending_id
    where m.pending_id is not null
      and (r.id is not null or m.pending_at<now()-interval '15 minutes')
  loop
    observed_at:=coalesce(sampled.created,now());
    tls:=case when sampled.status_code is not null then true
      when coalesce(sampled.error_msg,'') ~* '(certificate|ssl|tls)' then false else null end;
    heading:=null;
    incident:=null;
    if sampled.status_code between 200 and 299 then
      streak:=0;
      new_status:='online';
      update cvstudio_brand_private.demo_monitor_incident set ended_at=observed_at
        where project_id=sampled.project_id and endpoint=sampled.endpoint and ended_at is null
        returning id into incident;
      if found then heading:='Servicio restablecido'; end if;
    elsif sampled.status_code between 300 and 499 and sampled.status_code not in (404,410) then
      streak:=0;
      new_status:=case when sampled.status='down' then 'down' else 'warning' end;
    else
      streak:=least(sampled.failure_streak+1,2);
      new_status:=case when streak=2 or sampled.status='down' then 'down' else 'warning' end;
      if streak=2 and sampled.status<>'down' then
        insert into cvstudio_brand_private.demo_monitor_incident(project_id,endpoint,started_at,http_code,tls_valid)
          values(sampled.project_id,sampled.endpoint,observed_at,sampled.status_code,tls)
          on conflict do nothing returning id into incident;
        if found then heading:='Caída confirmada'; end if;
      end if;
    end if;
    if heading is not null then
      insert into public.cvstudio_brand_records(kind,data) values ('alert',jsonb_build_object(
        'title',heading||' · '||incident, 'heading',heading||' · '||sampled.name||
          case when sampled.endpoint='admin' then ' · Panel' else ' · Web pública' end,
        'status','Pendiente','risk',case when new_status='down' then 'Alto' else 'Bajo' end,
        'notes',case when sampled.status_code is null then 'Sin respuesta HTTP.' else 'HTTP '||sampled.status_code end,
        'source','Monitoreo CVStudio Master','demoSlug',sampled.slug,'demoEndpoint',sampled.endpoint));
    end if;
    update cvstudio_brand_private.demo_monitor set pending_id=null,pending_at=null,checked_at=observed_at,
      status=new_status,failure_streak=streak,http_code=sampled.status_code,tls_valid=tls,
      next_at=case when new_status in ('warning','down') then least(next_at,now()) else next_at end,
      response_ms=case when sampled.created is not null then
        greatest(0,least(900000,round(extract(epoch from sampled.created-sampled.pending_at)*1000)))::integer end
      where project_id=sampled.project_id and endpoint=sampled.endpoint;
  end loop;

  for due in
    select m.project_id,m.endpoint,a.slug,a.url
    from cvstudio_brand_private.demo_monitor m
    join cvstudio_brand_private.demo_monitor_active() a using(project_id,endpoint)
    where m.pending_id is null and m.next_at<=now()
    order by m.next_at,m.project_id,m.endpoint limit 40
    for update of m skip locked
  loop
    update cvstudio_brand_private.demo_monitor set
      pending_id=net.http_get(url:=due.url, headers:='{"Cache-Control":"no-cache"}'::jsonb,timeout_milliseconds:=7000),
      pending_at=clock_timestamp(),
      next_at=now()+case when due.slug='master-qa' or status in ('down','warning') then interval '5 minutes' else interval '60 minutes' end
    where project_id=due.project_id and endpoint=due.endpoint;
  end loop;
  if extract(minute from now())<5 then
    delete from cvstudio_brand_private.demo_monitor_incident where ended_at<now()-interval '90 days';
  end if;
end
$$;

-- Preserve the existing client's job, limits and scheduling contract.
alter function cvstudio_brand_private.web_tick() rename to web_tick_clients;
create function cvstudio_brand_private.web_tick() returns void
language plpgsql set search_path=''
as $$
begin
  perform cvstudio_brand_private.web_tick_clients();
  begin
    perform cvstudio_brand_private.demo_monitor_tick();
  exception when others then
    raise log 'CVStudio Master monitor tick failed: SQLSTATE %',sqlstate;
  end;
end
$$;

create function cvstudio_brand_private.demo_monitor_status(target uuid) returns jsonb
language plpgsql stable security definer set search_path=''
as $$
begin
  if cvstudio_brand_private.is_owner() is not true then raise insufficient_privilege; end if;
  return jsonb_build_object(
    'active',exists(select 1 from cvstudio_brand_private.demo_monitor_active() where project_id=target),
    'endpoints',coalesce((select jsonb_agg(jsonb_build_object(
      'endpoint',m.endpoint,'status',m.status,'checked_at',m.checked_at,'http_code',m.http_code,
      'tls_valid',m.tls_valid,'response_ms',m.response_ms,'next_at',m.next_at
    ) order by m.endpoint desc) from cvstudio_brand_private.demo_monitor m where m.project_id=target),'[]'::jsonb),
    'incidents',coalesce((select jsonb_agg(to_jsonb(i) order by i.started_at desc) from (
      select endpoint,started_at,ended_at,http_code,tls_valid from cvstudio_brand_private.demo_monitor_incident
      where project_id=target order by started_at desc limit 20
    ) i),'[]'::jsonb));
end
$$;
create function public.cvstudio_demo_monitor_status(target uuid) returns jsonb
language sql stable security invoker set search_path=''
as $$ select cvstudio_brand_private.demo_monitor_status(target) $$;

revoke all on function cvstudio_brand_private.demo_monitor_active(),cvstudio_brand_private.demo_monitor_tick(),
  cvstudio_brand_private.web_tick(),cvstudio_brand_private.web_tick_clients() from public,anon,authenticated,service_role;
revoke all on function cvstudio_brand_private.demo_monitor_status(uuid),public.cvstudio_demo_monitor_status(uuid)
  from public,anon,authenticated,service_role;
grant execute on function cvstudio_brand_private.demo_monitor_status(uuid),public.cvstudio_demo_monitor_status(uuid) to authenticated;
