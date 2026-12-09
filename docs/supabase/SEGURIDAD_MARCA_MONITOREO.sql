begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.cvstudio_web_targets (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid unique references public.cvstudio_brand_records(id),
  hostname text not null unique check (hostname ~ '^[a-z0-9][a-z0-9.-]{2,251}[a-z0-9]$'),
  enabled boolean not null default true,
  maintenance_until timestamptz,
  dkim_selectors text[] not null default '{}',
  next_web timestamptz not null default now(),
  next_security timestamptz not null default now(),
  last_web jsonb,
  last_security jsonb
);
create table public.cvstudio_web_checks (
  id uuid primary key default gen_random_uuid(),
  target_id uuid not null references public.cvstudio_web_targets(id),
  requested_at timestamptz not null default now(),
  finished_at timestamptz,
  security boolean not null,
  scheduled boolean not null,
  state text not null default 'queued' check (state in ('queued','running','complete','failed')),
  result jsonb
);
create index cvstudio_web_checks_target_recent on public.cvstudio_web_checks(target_id,requested_at desc);
create unique index cvstudio_web_one_pending on public.cvstudio_web_checks(target_id) where state in ('queued','running');
alter table public.cvstudio_web_targets enable row level security;
alter table public.cvstudio_web_checks enable row level security;
revoke all on public.cvstudio_web_targets,public.cvstudio_web_checks from public,anon,authenticated;
grant select on public.cvstudio_web_targets,public.cvstudio_web_checks to authenticated;
create policy web_targets_director on public.cvstudio_web_targets for select to authenticated using ((select cvstudio_brand_private.is_owner()));
create policy web_checks_director on public.cvstudio_web_checks for select to authenticated using ((select cvstudio_brand_private.is_owner()));

insert into public.cvstudio_web_targets(inventory_id,hostname)
select id,'cvstudio.com.ar' from public.cvstudio_brand_records
where kind='infrastructure' and data->>'type'='Dominio'
  and regexp_replace(lower(trim(data->>'title')),'^https?://|/$','','g') in ('cvstudio.com.ar','www.cvstudio.com.ar')
order by created_at limit 1;

select vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text,'cvstudio_web_monitor_worker');

create function cvstudio_brand_private.monitor_alert(host text, event_name text, event_id uuid, risk text, detail text)
returns void language sql set search_path='' as $$
  insert into public.cvstudio_brand_records(kind,data)
  values ('alert',jsonb_build_object('title',event_name || ' · ' || host || ' · ' || left(event_id::text,12),
    'heading',event_name || ' · ' || host,'status','Pendiente','risk',risk,'notes',detail,'source','Monitoreo web','webCheck',event_id))
  on conflict do nothing
$$;
revoke all on function cvstudio_brand_private.monitor_alert(text,text,uuid,text,text) from public,anon,authenticated;

create function cvstudio_brand_private.enqueue_web(target uuid, manual boolean)
returns integer language plpgsql security definer set search_path='' as $$
declare item record; job uuid; token text; jobs integer := 0;
begin
  if manual and not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  select decrypted_secret into strict token from vault.decrypted_secrets where name='cvstudio_web_monitor_worker';
  for item in select * from public.cvstudio_web_targets t
    where (target is null or t.id=target) and (manual or (t.enabled and t.next_web<=now()))
    and (not manual or not exists (select 1 from public.cvstudio_web_checks c
      where c.target_id=t.id and not c.scheduled and c.requested_at>now()-interval '1 minute'))
    order by t.next_web limit 5 for update skip locked
  loop
    insert into public.cvstudio_web_checks(target_id,security,scheduled)
    values (item.id,manual or item.next_security<=now(),not manual)
    on conflict do nothing returning id into job;
    if not found then continue; end if;
    perform net.http_post(url:='https://eqepkoegzyqklpxkrkhm.supabase.co/functions/v1/web-monitor',
      headers:=jsonb_build_object('Content-Type','application/json','X-Monitor-Token',token),
      body:=jsonb_build_object('id',job),timeout_milliseconds:=115000);
    jobs:=jobs+1;
  end loop;
  return jobs;
end
$$;
revoke all on function cvstudio_brand_private.enqueue_web(uuid,boolean) from public,anon,authenticated;
create function cvstudio_brand_private.request_web(target uuid)
returns integer language sql security definer set search_path='' as $$
  select cvstudio_brand_private.enqueue_web(target,true)
$$;
revoke all on function cvstudio_brand_private.request_web(uuid) from public,anon,authenticated;
grant execute on function cvstudio_brand_private.request_web(uuid) to authenticated;

create function public.cvstudio_web_analyze(target uuid default null)
returns integer language sql security invoker set search_path='' as $$
  select cvstudio_brand_private.request_web(target)
$$;
revoke all on function public.cvstudio_web_analyze(uuid) from public,anon,authenticated;
grant execute on function public.cvstudio_web_analyze(uuid) to authenticated;

create function cvstudio_brand_private.web_config(target uuid, active boolean, until_at timestamptz, selectors text[])
returns void language plpgsql security definer set search_path='' as $$
begin
  if not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  if active is null or selectors is null or cardinality(selectors)>5 or exists
    (select 1 from unnest(selectors) x where x is null or x !~ '^[A-Za-z0-9_-]{1,63}$') then raise invalid_parameter_value; end if;
  update public.cvstudio_web_targets set enabled=active,maintenance_until=until_at,dkim_selectors=selectors,
    next_security=case when dkim_selectors is distinct from selectors then now() else next_security end
  where id=target;
  if not found then raise invalid_parameter_value; end if;
end
$$;
revoke all on function cvstudio_brand_private.web_config(uuid,boolean,timestamptz,text[]) from public,anon,authenticated;
grant execute on function cvstudio_brand_private.web_config(uuid,boolean,timestamptz,text[]) to authenticated;
create function public.cvstudio_web_config(target uuid, active boolean, until_at timestamptz, selectors text[])
returns void language sql security invoker set search_path='' as $$
  select cvstudio_brand_private.web_config(target,active,until_at,selectors)
$$;
revoke all on function public.cvstudio_web_config(uuid,boolean,timestamptz,text[]) from public,anon,authenticated;
grant execute on function public.cvstudio_web_config(uuid,boolean,timestamptz,text[]) to authenticated;

create function cvstudio_brand_private.claim_web(job uuid, token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare claimed public.cvstudio_web_checks%rowtype; target public.cvstudio_web_targets%rowtype;
begin
  if token is null or not exists (select 1 from vault.decrypted_secrets where name='cvstudio_web_monitor_worker' and decrypted_secret=token)
    then return null; end if;
  update public.cvstudio_web_checks set state='running' where id=job and state='queued' returning * into claimed;
  if not found then return null; end if;
  select * into strict target from public.cvstudio_web_targets where id=claimed.target_id;
  return jsonb_build_object('hostname',target.hostname,'selectors',target.dkim_selectors,'security',claimed.security);
end
$$;
revoke all on function cvstudio_brand_private.claim_web(uuid,text) from public,anon,authenticated;
grant usage on schema cvstudio_brand_private to service_role;
grant execute on function cvstudio_brand_private.claim_web(uuid,text) to service_role;
create function public.cvstudio_web_claim(job uuid, token text)
returns jsonb language sql security invoker set search_path='' as $$select cvstudio_brand_private.claim_web(job,token)$$;
revoke all on function public.cvstudio_web_claim(uuid,text) from public,anon,authenticated;
grant execute on function public.cvstudio_web_claim(uuid,text) to service_role;

create function cvstudio_brand_private.finish_web(job uuid, payload jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare c public.cvstudio_web_checks%rowtype; t public.cvstudio_web_targets%rowtype;
  web jsonb := payload->'web'; security_result jsonb := payload->'security';
  finding jsonb; before_state text; now_state text := web->>'state';
begin
  if pg_column_size(payload)>22000 then raise invalid_parameter_value; end if;
  select * into c from public.cvstudio_web_checks where id=job and state='running' for update;
  if not found then return; end if;
  select * into strict t from public.cvstudio_web_targets where id=c.target_id for update;
  if web is null or now_state not in ('online','warning','down') then raise invalid_parameter_value; end if;
  update public.cvstudio_web_checks set state='complete',finished_at=clock_timestamp(),result=payload where id=job;
  before_state:=t.last_web->>'confirmed';
  update public.cvstudio_web_targets set
    last_web=web || jsonb_build_object('checkedAt',clock_timestamp(),'confirmed',
      case when now_state='warning' or t.maintenance_until>now() then before_state else now_state end),
    last_security=case when security_result is not null then security_result || jsonb_build_object('checkedAt',clock_timestamp()) else last_security end,
    next_web=case when c.scheduled or next_web<=now() then date_trunc('hour',now()) +
      (floor(extract(minute from now())/5)+1)*interval '5 minutes' else next_web end,
    next_security=case when security_result is not null then now()+interval '1 day' else next_security end
  where id=t.id;
  if t.maintenance_until is null or t.maintenance_until<=now() then
    if now_state='down' and before_state is distinct from 'down' then
      perform cvstudio_brand_private.monitor_alert(t.hostname,'Caída confirmada',job,'Alto','La web falló en dos comprobaciones consecutivas del mismo análisis.');
    elsif now_state='online' and before_state='down' then
      perform cvstudio_brand_private.monitor_alert(t.hostname,'Servicio restablecido',job,'Bajo','El sitio volvió a responder correctamente.');
    end if;
  end if;
  for finding in select value from jsonb_array_elements(coalesce(security_result->'findings','[]')) loop
    if not exists (select 1 from jsonb_array_elements(coalesce(t.last_security->'findings','[]')) prior where prior->>'code'=finding->>'code') then
      perform cvstudio_brand_private.monitor_alert(t.hostname,left(finding->>'label',90),job,'Medio',left(finding->>'detail',400));
    end if;
  end loop;
end
$$;
revoke all on function cvstudio_brand_private.finish_web(uuid,jsonb) from public,anon,authenticated;
grant usage on schema cvstudio_brand_private to service_role;
grant execute on function cvstudio_brand_private.finish_web(uuid,jsonb) to service_role;
create function public.cvstudio_web_finish(job uuid, payload jsonb)
returns void language sql security invoker set search_path='' as $$select cvstudio_brand_private.finish_web(job,payload)$$;
revoke all on function public.cvstudio_web_finish(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.cvstudio_web_finish(uuid,jsonb) to service_role;

create function cvstudio_brand_private.web_tick()
returns void language plpgsql set search_path='' as $$
declare missed record;
begin
  for missed in update public.cvstudio_web_checks c set state='failed',finished_at=clock_timestamp()
    where state in ('queued','running') and requested_at<now()-interval '4 minutes'
    returning c.id,c.target_id,c.scheduled
  loop
    if missed.scheduled and not exists (select 1 from public.cvstudio_brand_records
      where kind='alert' and data->>'heading'='Falla de verificación programada · ' ||
        (select hostname from public.cvstudio_web_targets where id=missed.target_id) and created_at>now()-interval '1 day') then
      perform cvstudio_brand_private.monitor_alert((select hostname from public.cvstudio_web_targets where id=missed.target_id),
        'Falla de verificación programada',missed.id,'Medio','El servidor no confirmó la ejecución dentro del tiempo previsto.');
    end if;
  end loop;
  perform cvstudio_brand_private.enqueue_web(null,false);
  if extract(minute from now())<5 then
    delete from public.cvstudio_web_checks where finished_at < now()-case when security then interval '90 days' else interval '30 days' end;
  end if;
end
$$;
revoke all on function cvstudio_brand_private.web_tick() from public,anon,authenticated;
commit;
