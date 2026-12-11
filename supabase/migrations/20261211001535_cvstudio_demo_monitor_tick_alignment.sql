-- Align due times with the scheduled slots and accept subsecond legacy offsets.
create or replace function cvstudio_brand_private.demo_monitor_tick() returns void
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
  tick_at timestamptz := date_bin(interval '5 minutes',now(),timestamptz '2000-01-01 00:00:00+00');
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
    where m.pending_id is null and m.next_at<=now()+interval '1 second'
    order by m.next_at,m.project_id,m.endpoint limit 40
    for update of m skip locked
  loop
    update cvstudio_brand_private.demo_monitor set
      pending_id=net.http_get(url:=due.url, headers:='{"Cache-Control":"no-cache"}'::jsonb,timeout_milliseconds:=7000),
      pending_at=clock_timestamp(),
      next_at=tick_at+case when due.slug='master-qa' or status in ('down','warning') then interval '5 minutes' else interval '60 minutes' end
    where project_id=due.project_id and endpoint=due.endpoint;
  end loop;
  if extract(minute from now())<5 then
    delete from cvstudio_brand_private.demo_monitor_incident where ended_at<now()-interval '90 days';
  end if;
end
$$;
