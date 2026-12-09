begin;
alter table public.cvstudio_web_targets
  add column site_url text,
  add column client jsonb,
  add column frequency smallint not null default 5 check (frequency in (5,10,15,30,60)),
  add column check_www boolean not null default false,
  add column archived_at timestamptz,
  add column maintenance_from timestamptz,
  add column incidents jsonb not null default '{}'::jsonb;
alter table public.cvstudio_web_targets drop constraint cvstudio_web_targets_hostname_key;
create unique index cvstudio_web_brand_hostname on public.cvstudio_web_targets(hostname) where site_url is null;
create unique index cvstudio_web_client_website on public.cvstudio_web_targets(site_url) where site_url is not null;
alter table public.cvstudio_web_checks add column site_url text;

create table public.cvstudio_web_stats (
  target_id uuid references public.cvstudio_web_targets(id) on delete cascade,
  bucket timestamptz,
  online integer not null default 0,
  down integer not null default 0,
  warning integer not null default 0,
  ms_sum bigint not null default 0,
  ms_count integer not null default 0,
  primary key(target_id,bucket)
);
create table public.cvstudio_web_client_events (
  id uuid primary key default gen_random_uuid(),
  target_id uuid not null references public.cvstudio_web_targets(id) on delete cascade,
  kind text not null check (kind in ('outage','maintenance')),
  started_at timestamptz not null,
  ended_at timestamptz,
  evidence jsonb
);
create index cvstudio_web_client_events_recent on public.cvstudio_web_client_events(target_id,started_at desc);
create unique index cvstudio_web_one_open_outage on public.cvstudio_web_client_events(target_id) where kind='outage' and ended_at is null;
alter table public.cvstudio_web_stats enable row level security;
alter table public.cvstudio_web_client_events enable row level security;
revoke all on public.cvstudio_web_stats,public.cvstudio_web_client_events from public,anon,authenticated;
grant select on public.cvstudio_web_stats,public.cvstudio_web_client_events to authenticated;
create policy web_stats_director on public.cvstudio_web_stats for select to authenticated using ((select cvstudio_brand_private.is_owner()));
create policy web_client_events_director on public.cvstudio_web_client_events for select to authenticated using ((select cvstudio_brand_private.is_owner()));

create function cvstudio_brand_private.enqueue_web_scope(target uuid, manual boolean, scope text)
returns integer language plpgsql security definer set search_path='' as $$
declare item record; job uuid; token text; jobs integer := 0;
begin
  if manual and not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  select decrypted_secret into strict token from vault.decrypted_secrets where name='cvstudio_web_monitor_worker';
  for item in select * from public.cvstudio_web_targets t
    where (target is null or t.id=target) and t.archived_at is null
    and (scope='all' or (scope='client')=(t.site_url is not null))
    and (manual and (t.site_url is null or t.enabled) or (not manual and t.enabled and t.next_web<=now()))
    and (not manual or not exists (select 1 from public.cvstudio_web_checks c
      where c.target_id=t.id and not c.scheduled and c.requested_at>now()-interval '1 minute'))
    order by t.next_web limit 5 for update skip locked
  loop
    insert into public.cvstudio_web_checks(target_id,security,scheduled,site_url)
    values (item.id,manual or item.next_security<=now(),not manual,item.site_url)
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
revoke all on function cvstudio_brand_private.enqueue_web_scope(uuid,boolean,text) from public,anon,authenticated;
create or replace function cvstudio_brand_private.enqueue_web(target uuid, manual boolean)
returns integer language sql security definer set search_path='' as $$
  select cvstudio_brand_private.enqueue_web_scope(target,manual,case when manual then 'brand' else 'all' end)
$$;
create function cvstudio_brand_private.analyze_clients(target uuid)
returns integer language sql security definer set search_path='' as $$
  select cvstudio_brand_private.enqueue_web_scope(target,true,'client')
$$;

create function cvstudio_brand_private.save_web_client(target uuid, payload jsonb, command text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  current_target public.cvstudio_web_targets%rowtype;
  new_url text := payload->>'site_url';
  host text;
  details jsonb := payload->'client';
  enabled_flag boolean;
  include_www boolean;
  cadence smallint;
  start_at timestamptz;
  end_at timestamptz;
  expiry date;
  changed boolean;
  queued integer := 0;
begin
  if not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(470105);
  if target is not null then
    select * into strict current_target from public.cvstudio_web_targets where id=target and site_url is not null for update;
  end if;
  if command='delete' and target is not null then
    if exists(select 1 from public.cvstudio_web_checks where target_id=target and state in ('queued','running')) then
      raise exception 'Hay una comprobación en curso. Reintentá al terminar.';
    end if;
    delete from public.cvstudio_brand_records where kind='alert' and data->>'clientTarget'=target::text;
    delete from public.cvstudio_web_checks where target_id=target;
    if exists(select 1 from storage.objects where bucket_id='cvstudio-client-projects' and split_part(name,'/',1)=target::text) then
      raise exception 'Retirá los archivos privados antes de eliminar este cliente.';
    end if;
    delete from public.cvstudio_web_targets where id=target;
    return jsonb_build_object('id',target);
  elsif command='archive' and target is not null then
    update public.cvstudio_web_targets set archived_at=now(),enabled=false where id=target;
    return jsonb_build_object('id',target);
  end if;
  if command is distinct from 'save' or jsonb_typeof(details) is distinct from 'object' or octet_length(details::text)>55000
    or length(btrim(coalesce(details->>'name',''))) not between 1 and 120
    or details - array['name','logo','admin','contact','whatsapp','email','hosting','registrar','repo','delivered','expires','notes','category'] <> '{}'::jsonb
    or exists(select 1 from jsonb_each(details) p where jsonb_typeof(p.value)<>'string')
    or coalesce(new_url,'') !~ '^https?://[a-z0-9.-]+/[^[:space:]?#]*$' or length(new_url)>840
    or strpos(new_url,chr(92))>0 or new_url ~* '%(0[0-9a-f]|1[0-9a-f]|7f|2f|5c)'
    or (payload->>'authorized') is distinct from 'true'
  then raise invalid_parameter_value; end if;
  host:=split_part(split_part(new_url,'://',2),'/',1);
  if length(host)>253 or host !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{2,59})$'
    or host ~ '(^|\.)(localhost|local|internal|lan|test|example|invalid|onion)$' then raise invalid_parameter_value; end if;
  if exists(select 1 from jsonb_each_text(details) pair where pair.key<>'logo' and length(pair.value)>case when pair.key='notes' then 2000 else 300 end)
    or (details ? 'logo' and details->>'logo' !~ '^data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$')
    or (details ? 'admin' and details->>'admin' !~ '^https?://[^[:space:]@?#]+$')
    or (details ? 'repo' and details->>'repo' !~ '^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?$')
    or (details ? 'email' and details->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
  then raise invalid_parameter_value; end if;
  if details ? 'expires' then expiry:=(details->>'expires')::date; end if;
  if details ? 'delivered' then perform (details->>'delivered')::date; end if;
  enabled_flag:=coalesce((payload->>'enabled')::boolean,true);
  include_www:=coalesce((payload->>'check_www')::boolean,false);
  cadence:=coalesce((payload->>'frequency')::smallint,5);
  start_at:=(payload->>'maintenance_from')::timestamptz;
  end_at:=(payload->>'maintenance_until')::timestamptz;
  if (start_at is null)<>(end_at is null) or end_at<=start_at then raise invalid_parameter_value; end if;
  if target is null and (select count(*) from public.cvstudio_web_targets where site_url is not null)>=40 then
    raise exception 'Se alcanzó el límite de 40 registros, incluidos los archivados.';
  end if;
  if enabled_flag and (select count(*) from public.cvstudio_web_targets where site_url is not null and enabled
      and archived_at is null and id is distinct from target)>=4 then
    raise exception 'El límite inicial es de cuatro sitios de clientes activos. Pausá otro sitio para activar este.';
  end if;
  if target is null then
    insert into public.cvstudio_web_targets(hostname,site_url,client,enabled,frequency,check_www,maintenance_from,maintenance_until)
    values(host,new_url,details,enabled_flag,cadence,include_www,start_at,end_at) returning id into target;
    changed:=true;
  else
    changed:=current_target.site_url<>new_url or current_target.check_www<>include_www;
    if changed and exists(select 1 from public.cvstudio_web_checks where target_id=target and state in ('queued','running')) then
      raise exception 'Hay una comprobación en curso. Reintentá al terminar.';
    end if;
    if current_target.site_url<>new_url then
      update public.cvstudio_web_client_events set ended_at=now() where target_id=target and kind='outage' and ended_at is null;
      delete from public.cvstudio_web_stats where target_id=target;
    end if;
    update public.cvstudio_web_targets set hostname=host,site_url=new_url,client=details,enabled=enabled_flag,
      frequency=cadence,check_www=include_www,archived_at=null,maintenance_from=start_at,maintenance_until=end_at,
      last_web=case when changed then null else last_web end,last_security=case when changed then null else last_security end,
      incidents=case when current_target.site_url<>new_url then '{}'::jsonb else incidents end,
      next_web=case when changed or enabled_flag<>current_target.enabled or cadence<>current_target.frequency then now() else next_web end,
      next_security=case when changed then now() else next_security end
    where id=target;
  end if;
  if start_at is not null and (start_at is distinct from current_target.maintenance_from or end_at is distinct from current_target.maintenance_until) then
    insert into public.cvstudio_web_client_events(target_id,kind,started_at,ended_at)
    values(target,'maintenance',start_at,end_at);
  end if;
  if enabled_flag and (changed or current_target.enabled=false) then
    queued:=cvstudio_brand_private.enqueue_web_scope(target,true,'client');
  end if;
  return jsonb_build_object('id',target,'queued',queued);
end
$$;

revoke all on function cvstudio_brand_private.save_web_client(uuid,jsonb,text),
  cvstudio_brand_private.analyze_clients(uuid) from public,anon,authenticated;
grant execute on function cvstudio_brand_private.save_web_client(uuid,jsonb,text),
  cvstudio_brand_private.analyze_clients(uuid) to authenticated;
create function public.cvstudio_web_client_save(target uuid,payload jsonb,command text)
returns jsonb language sql security invoker set search_path='' as $$select cvstudio_brand_private.save_web_client(target,payload,command)$$;
create function public.cvstudio_web_clients_analyze(target uuid default null)
returns integer language sql security invoker set search_path='' as $$select cvstudio_brand_private.analyze_clients(target)$$;
revoke all on function public.cvstudio_web_client_save(uuid,jsonb,text),public.cvstudio_web_clients_analyze(uuid) from public,anon,authenticated;
grant execute on function public.cvstudio_web_client_save(uuid,jsonb,text),public.cvstudio_web_clients_analyze(uuid) to authenticated;

create or replace function cvstudio_brand_private.claim_web(job uuid, token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare claimed public.cvstudio_web_checks%rowtype; target public.cvstudio_web_targets%rowtype;
begin
  if token is null or not exists (select 1 from vault.decrypted_secrets where name='cvstudio_web_monitor_worker' and decrypted_secret=token)
    then return null; end if;
  update public.cvstudio_web_checks set state='running' where id=job and state='queued' returning * into claimed;
  if not found then return null; end if;
  select * into strict target from public.cvstudio_web_targets where id=claimed.target_id;
  if target.site_url is not null and (target.archived_at is not null or not target.enabled or target.site_url is distinct from claimed.site_url) then
    update public.cvstudio_web_checks set state='failed',finished_at=now() where id=job;
    return null;
  end if;
  return jsonb_build_object('hostname',target.hostname,'selectors',target.dkim_selectors,'security',claimed.security,
    'clientUrl',target.site_url,'checkWww',target.check_www);
end
$$;

create function cvstudio_brand_private.client_alert(t public.cvstudio_web_targets, label text, job uuid, risk text, evidence text)
returns void language sql set search_path='' as $$
  insert into public.cvstudio_brand_records(kind,data)
  values ('alert',jsonb_build_object('title',label || ' · ' || job,'heading',label || ' · ' || (t.client->>'name') || ' · ' || t.hostname,
    'status','Pendiente','risk',risk,'notes',evidence,'source','Monitoreo web','webCheck',job,'clientTarget',t.id))
  on conflict do nothing
$$;
revoke all on function cvstudio_brand_private.client_alert(public.cvstudio_web_targets,text,uuid,text,text) from public,anon,authenticated;

create function cvstudio_brand_private.finish_web_client(c public.cvstudio_web_checks,t public.cvstudio_web_targets,payload jsonb)
returns void language plpgsql set search_path='' as $$
declare
  web jsonb := payload->'web';
  sec jsonb := payload->'security';
  observed text := web->>'state';
  at_time timestamptz := clock_timestamp();
  collecting boolean := not coalesce(at_time between t.maintenance_from and t.maintenance_until,false);
  response_ms integer := case when web->'apex'->>'http' is not null then (web->'apex'->>'ms')::integer end;
  issue text := concat_ws(' · ',web->'apex'->>'error',web->'apex'->>'http',web->'www'->>'error',web->'www'->>'http');
  event_time timestamptz;
  expiry date;
  flags jsonb := t.incidents;
  streak integer := coalesce((flags->>'warning')::integer,0);
begin
  if not t.enabled or t.archived_at is not null or c.site_url is distinct from t.site_url then
    update public.cvstudio_web_checks set state='failed',finished_at=at_time where id=c.id;
    return;
  end if;
  if observed is null or observed not in ('online','warning','down')
    or (observed='down' and coalesce((web->>'attempts')::integer,0)<2) then raise invalid_parameter_value; end if;
  update public.cvstudio_web_checks set state='complete',finished_at=at_time,result=payload where id=c.id;
  if collecting then
    insert into public.cvstudio_web_stats(target_id,bucket,online,down,warning,ms_sum,ms_count)
    values(t.id,date_trunc('hour',at_time),(observed='online')::int,(observed='down')::int,(observed='warning')::int,
      coalesce(response_ms,0),(response_ms is not null)::int)
    on conflict(target_id,bucket) do update set online=cvstudio_web_stats.online+excluded.online,
      down=cvstudio_web_stats.down+excluded.down,warning=cvstudio_web_stats.warning+excluded.warning,
      ms_sum=cvstudio_web_stats.ms_sum+excluded.ms_sum,ms_count=cvstudio_web_stats.ms_count+excluded.ms_count;
    if observed='down' then
      insert into public.cvstudio_web_client_events(target_id,kind,started_at,evidence)
      values(t.id,'outage',coalesce((web->>'detectedAt')::timestamptz,c.requested_at),web->'apex')
      on conflict do nothing returning started_at into event_time;
      if found then perform cvstudio_brand_private.client_alert(t,'Caída confirmada',c.id,'Alto','Dos comprobaciones fallidas · ' || issue); end if;
    elsif observed='online' then
      update public.cvstudio_web_client_events set ended_at=at_time where target_id=t.id and kind='outage' and ended_at is null returning started_at into event_time;
      if found then perform cvstudio_brand_private.client_alert(t,'Servicio restablecido',c.id,'Bajo',
        'HTTP ' || (web->'apex'->>'http') || ' · Duración: ' || date_trunc('second',at_time-event_time)::text); end if;
    end if;
    streak:=case when observed='warning' then least(streak+1,3) else 0 end;
    if streak=3 and coalesce((flags->>'warning')::integer,0)<3 then
      perform cvstudio_brand_private.client_alert(t,'Respuestas irregulares reiteradas',c.id,'Medio',issue);
    end if;
    flags:=flags || jsonb_build_object('warning',streak);
  end if;
  for expiry in select value::date from (values (sec->'tls'->>'expires'),(sec->'tlsWww'->>'expires')) e(value)
    where value is not null order by value::date limit 1
  loop
    if expiry<=current_date+30 and flags->>'tlsExpiry' is distinct from expiry::text then
      perform cvstudio_brand_private.client_alert(t,'Vencimiento de certificado TLS',c.id,'Medio',expiry::text);
      flags:=flags || jsonb_build_object('tlsExpiry',expiry);
    end if;
  end loop;
  expiry:=(t.client->>'expires')::date;
  if expiry<=current_date+30 and flags->>'domainExpiry' is distinct from expiry::text then
    perform cvstudio_brand_private.client_alert(t,'Vencimiento de dominio',c.id,'Medio','Fecha registrada: ' || expiry);
    flags:=flags || jsonb_build_object('domainExpiry',expiry);
  end if;
  update public.cvstudio_web_targets set last_web=web || jsonb_build_object('checkedAt',at_time),
    last_security=case when sec is null then last_security else sec || jsonb_build_object('checkedAt',at_time) end,
    incidents=flags,
    next_web=case when c.scheduled or next_web<=at_time then
      date_trunc('hour',c.requested_at)+floor(extract(minute from c.requested_at)/5)*interval '5 minutes'+make_interval(mins=>t.frequency)
      else next_web end,
    next_security=case when sec is null then next_security else at_time+interval '1 day' end
  where id=t.id;
end
$$;
revoke all on function cvstudio_brand_private.finish_web_client(public.cvstudio_web_checks,public.cvstudio_web_targets,jsonb) from public,anon,authenticated;

create or replace function cvstudio_brand_private.finish_web(job uuid, payload jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare c public.cvstudio_web_checks%rowtype; t public.cvstudio_web_targets%rowtype;
  web jsonb := payload->'web'; security_result jsonb := payload->'security';
  before_state text; now_state text := web->>'state';
begin
  if pg_column_size(payload)>22000 then raise invalid_parameter_value; end if;
  select * into c from public.cvstudio_web_checks where id=job and state='running' for update;
  if not found then return; end if;
  select * into strict t from public.cvstudio_web_targets where id=c.target_id for update;
  if t.site_url is not null then perform cvstudio_brand_private.finish_web_client(c,t,payload); return; end if;
  if web is null or now_state not in ('online','warning','down') then raise invalid_parameter_value; end if;
  if jsonb_typeof(security_result->'controls')='object' then
    security_result:=security_result || jsonb_build_object('controls',
      cvstudio_brand_private.web_control_status(t.hostname,job,t.last_security,security_result->'controls'));
    payload:=jsonb_set(payload,'{security}',security_result);
  end if;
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
end
$$;

create or replace function cvstudio_brand_private.web_config(target uuid, active boolean, until_at timestamptz, selectors text[])
returns void language plpgsql security definer set search_path='' as $$
begin
  if not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  if active is null or selectors is null or cardinality(selectors)>5 or exists
    (select 1 from unnest(selectors) x where x is null or x !~ '^[A-Za-z0-9_-]{1,63}$') then raise invalid_parameter_value; end if;
  update public.cvstudio_web_targets set enabled=active,maintenance_until=until_at,dkim_selectors=selectors,
    next_security=case when dkim_selectors is distinct from selectors then now() else next_security end
  where id=target and site_url is null;
  if not found then raise invalid_parameter_value; end if;
end
$$;
create or replace function cvstudio_brand_private.web_tick()
returns void language plpgsql set search_path='' as $$
declare missed record; t public.cvstudio_web_targets%rowtype;
begin
  for missed in update public.cvstudio_web_checks c set state='failed',finished_at=clock_timestamp()
    where state in ('queued','running') and requested_at<now()-interval '4 minutes'
    returning c.id,c.target_id,c.scheduled
  loop
    select * into t from public.cvstudio_web_targets where id=missed.target_id;
    if t.site_url is not null then
      if t.enabled and t.archived_at is null and (missed.scheduled or t.last_web is null)
        and not exists(select 1 from public.cvstudio_brand_records where kind='alert' and data->>'clientTarget'=t.id::text
            and data->>'heading' like 'Falla de verificación programada%' and created_at>now()-interval '1 day') then
        perform cvstudio_brand_private.client_alert(t,'Falla de verificación programada',missed.id,'Medio','No se recibió el resultado del servidor.');
      end if;
    elsif missed.scheduled and not exists (select 1 from public.cvstudio_brand_records
      where kind='alert' and data->>'heading'='Falla de verificación programada · ' ||
        (select hostname from public.cvstudio_web_targets where id=missed.target_id) and created_at>now()-interval '1 day') then
      perform cvstudio_brand_private.monitor_alert((select hostname from public.cvstudio_web_targets where id=missed.target_id),
        'Falla de verificación programada',missed.id,'Medio','El servidor no confirmó la ejecución dentro del tiempo previsto.');
    end if;
  end loop;
  perform cvstudio_brand_private.enqueue_web(null,false);
  if extract(minute from now())<5 then
    perform cvstudio_brand_private.project_reminders();
    delete from public.cvstudio_web_stats where bucket < now()-interval '90 days';
    delete from public.cvstudio_web_checks where site_url is not null and finished_at<now()-interval '7 days';
    delete from public.cvstudio_web_checks where site_url is null and finished_at < now()-case when security then interval '90 days' else interval '30 days' end;
  end if;
end
$$;
revoke all on function cvstudio_brand_private.web_tick() from public,anon,authenticated;
create table public.cvstudio_web_project_items (
  id uuid primary key default gen_random_uuid(),
  target_id uuid not null references public.cvstudio_web_targets(id) on delete cascade,
  kind text not null check(kind in ('mail','cloudflare','supabase','github','domain','hosting','access','document','reminder','maintenance','transfer','delivery')),
  data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=16000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1
);
create index web_project_items_target on public.cvstudio_web_project_items(target_id,kind,created_at desc);
alter table public.cvstudio_web_project_items enable row level security;
revoke all on public.cvstudio_web_project_items from public,anon,authenticated;
grant select on public.cvstudio_web_project_items to authenticated;
create policy web_project_items_director on public.cvstudio_web_project_items for select to authenticated using ((select cvstudio_brand_private.is_owner()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('cvstudio-client-projects','cvstudio-client-projects',false,10485760,
  array['application/pdf','image/png','image/jpeg','image/webp','text/plain','application/zip']);
create policy web_documents_anon_boundary on storage.objects as restrictive for all to anon
  using (bucket_id<>'cvstudio-client-projects') with check (bucket_id<>'cvstudio-client-projects');
create policy web_documents_boundary on storage.objects as restrictive for all to authenticated
  using (bucket_id<>'cvstudio-client-projects' or (select cvstudio_brand_private.is_owner()))
  with check (bucket_id<>'cvstudio-client-projects' or (select cvstudio_brand_private.is_owner()));
create function cvstudio_brand_private.client_document_slot()
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not cvstudio_brand_private.is_owner() then return false; end if;
  perform pg_advisory_xact_lock(470106);
  return (select count(*) from storage.objects where bucket_id='cvstudio-client-projects') < 20;
end
$$;
revoke all on function cvstudio_brand_private.client_document_slot() from public,anon,authenticated;
grant execute on function cvstudio_brand_private.client_document_slot() to authenticated;
create policy web_documents_quota on storage.objects as restrictive for insert to authenticated
  with check (bucket_id<>'cvstudio-client-projects' or (select cvstudio_brand_private.client_document_slot()));
create policy web_documents_select on storage.objects for select to authenticated
  using (bucket_id='cvstudio-client-projects' and (select cvstudio_brand_private.is_owner()));
create policy web_documents_insert on storage.objects for insert to authenticated
  with check (bucket_id='cvstudio-client-projects' and (select cvstudio_brand_private.is_owner()));
create policy web_documents_path on storage.objects as restrictive for insert to authenticated
  with check (bucket_id<>'cvstudio-client-projects' or (name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/file\.(pdf|png|jpg|webp|txt|zip)$'
    and exists (select 1 from public.cvstudio_web_targets t where t.id::text=split_part(name,'/',1) and t.site_url is not null)));
create policy web_documents_immutable on storage.objects as restrictive for update to public
  using (bucket_id<>'cvstudio-client-projects') with check (bucket_id<>'cvstudio-client-projects');
create policy web_documents_delete on storage.objects for delete to authenticated
  using(bucket_id='cvstudio-client-projects' and (select cvstudio_brand_private.is_owner()));
create policy web_documents_keep_registered on storage.objects as restrictive for delete to authenticated
  using(bucket_id<>'cvstudio-client-projects' or not exists(select 1 from public.cvstudio_web_project_items i
    where i.kind='document' and i.data->>'path'=name));

create function cvstudio_brand_private.project_item(target uuid,item uuid,item_kind text,fields jsonb,operation text,expected integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  prior public.cvstudio_web_project_items%rowtype;
  keys text[];
  client_name text;
begin
  if not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  select client->>'name' into strict client_name from public.cvstudio_web_targets where id=target and site_url is not null for update;
  if item is not null then
    select * into strict prior from public.cvstudio_web_project_items where id=item and target_id=target for update;
    if expected is distinct from prior.revision or item_kind is distinct from prior.kind then
      raise exception 'El registro cambió. Volvé a abrirlo antes de editar.';
    end if;
  end if;
  if operation='delete' and item is not null and item_kind<>'transfer' then
    delete from public.cvstudio_web_project_items where id=item;
  elsif operation='open' and prior.kind='access' and prior.data->>'status'='Activo' then
    null;
  elsif operation='save' then
    keys:=case item_kind
      when 'mail' then array['title','email','purpose','provider','sender','owner','transfer','notes']
      when 'cloudflare' then array['title','email','owner','account','reference','project','services','domain','url','plan','transfer','notes']
      when 'supabase' then array['title','email','owner','organization','project','reference','endpoint','url','region','plan','services','created','transfer','notes']
      when 'github' then array['title','account','organization','owner','repository','url','branch','visibility','deployment','published','transfer','notes']
      when 'domain' then array['title','primary','provider','owner','account','acquired','due','renews','amount','dns','transfer','notes']
      when 'hosting' then array['title','provider','owner','plan','due','transfer','notes']
      when 'access' then array['title','url','login','role','owner','reference','status','notes']
      when 'document' then array['title','category','path','notes']
      when 'reminder' then array['title','category','due','offsets','custom','status','notes']
      when 'maintenance' then array['title','at','category','reason','changes','responsible','version','status','evidence','notes','next']
      when 'delivery' then array['title','services','functions','responsibilities']
    end;
    if keys is null or jsonb_typeof(fields) is distinct from 'object' or fields-keys <> '{}'::jsonb
      or length(btrim(coalesce(fields->>'title',''))) not between 1 and 120
      or exists(select 1 from jsonb_each(fields) where jsonb_typeof(value)<>'string')
      or coalesce(fields->>'url','') !~ '^(https://[^[:space:]@?#]+)?$'
      or coalesce(fields->>'endpoint','') !~ '^(https://[^[:space:]@?#]+)?$'
      or coalesce(fields->>'evidence','') !~ '^(https://[^[:space:]@?#]+)?$'
      or (item_kind='access' and (coalesce(fields->>'status','') not in ('Activo','Revocado')
        or coalesce(fields->>'reference','') !~ '^[[:alnum:] ._:-]{1,120}$' or fields ? 'notes'))
      or (item_kind='reminder' and (coalesce(fields->>'due','')='' or coalesce(fields->>'status','') not in ('Pendiente','Completado')
        or coalesce(fields->>'offsets','') !~ '^((30|15|7|1)(,(30|15|7|1))*)?$'))
      or (item_kind='document' and (coalesce(fields->>'path','') !~ ('^' || target::text || '/[0-9a-f-]{36}/file\.(pdf|png|jpg|webp|txt|zip)$')
        or not exists(select 1 from storage.objects where bucket_id='cvstudio-client-projects' and name=fields->>'path')))
    then raise invalid_parameter_value; end if;
    perform (fields->>'due')::date,(fields->>'transfer')::date,(fields->>'custom')::date;
    if item is null then
      if (select count(*) from public.cvstudio_web_project_items where target_id=target and kind=item_kind)>=100 then
        raise exception 'Se alcanzó el límite de registros de este apartado.';
      end if;
      insert into public.cvstudio_web_project_items(target_id,kind,data) values(target,item_kind,fields) returning id into item;
    else
      update public.cvstudio_web_project_items set data=fields,updated_at=now(),revision=revision+1 where id=item;
    end if;
    if item_kind in ('mail','cloudflare','supabase','github','domain','hosting')
      and fields->>'transfer' is not null and (fields->>'transfer' is distinct from prior.data->>'transfer'
        or fields->>'owner' is distinct from prior.data->>'owner') then
      insert into public.cvstudio_web_project_items(target_id,kind,data)
      values(target,'transfer',jsonb_build_object('title',fields->>'title','date',fields->>'transfer','from',prior.data->>'owner','to',fields->>'owner'));
    end if;
  else
    raise invalid_parameter_value;
  end if;
  insert into public.cvstudio_brand_log(actor,action,record_id,kind)
    values(auth.uid(),case operation when 'open' then 'Consulta de referencia de bóveda' else 'Ficha de cliente: ' || operation end,item,item_kind);
  return item;
end
$$;
revoke all on function cvstudio_brand_private.project_item(uuid,uuid,text,jsonb,text,integer) from public,anon,authenticated;
grant execute on function cvstudio_brand_private.project_item(uuid,uuid,text,jsonb,text,integer) to authenticated;
create function public.cvstudio_web_project_item(target uuid,item uuid,item_kind text,fields jsonb,operation text,expected integer)
returns uuid language sql security invoker set search_path='' as $$
  select cvstudio_brand_private.project_item(target,item,item_kind,fields,operation,expected)
$$;
revoke all on function public.cvstudio_web_project_item(uuid,uuid,text,jsonb,text,integer) from public,anon,authenticated;
grant execute on function public.cvstudio_web_project_item(uuid,uuid,text,jsonb,text,integer) to authenticated;

create function cvstudio_brand_private.project_reminders()
returns void language sql set search_path='' as $$
  with today as (select (now() at time zone 'America/Argentina/Buenos_Aires')::date d),
  due as (
    select i.id,i.target_id,i.data->>'title' title,(i.data->>'due')::date deadline
    from public.cvstudio_web_project_items i,today
    where i.kind='reminder' and i.data->>'status'='Pendiente'
      and (today.d=(i.data->>'custom')::date or ((i.data->>'due')::date-today.d)::text=any(string_to_array(i.data->>'offsets',',')))
    union all
    select i.id,i.target_id,i.data->>'title',(i.data->>'due')::date
    from public.cvstudio_web_project_items i,today where i.kind in ('hosting','domain')
      and (i.data->>'due')::date-today.d in (30,15,7,1)
  )
  insert into public.cvstudio_brand_records(kind,data)
  select 'alert',jsonb_build_object('title','Recordatorio de cliente · ' || due.id || ' · ' || today.d,
    'heading',due.title || ' · ' || (t.client->>'name'),'notes','Fecha prevista: ' || to_char(due.deadline,'DD/MM/YYYY'),
    'status','Pendiente','risk','Bajo','source','Monitoreo web','clientTarget',t.id)
  from due join public.cvstudio_web_targets t on t.id=due.target_id cross join today
  where t.archived_at is null on conflict do nothing
$$;
revoke all on function cvstudio_brand_private.project_reminders() from public,anon,authenticated;

commit;
