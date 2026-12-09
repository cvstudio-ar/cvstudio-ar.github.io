begin;

create function cvstudio_brand_private.web_control_status(host text, job uuid, prior jsonb, observed jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
  output jsonb := '{}'::jsonb;
  control record;
  previous jsonb;
  old_label text;
  heading text;
  open_alert uuid;
  current_state text;
  last_observed text;
  resolved timestamptz;
begin
  for control in select key,value from jsonb_each(observed) loop
    if control.key not in ('redirect','dns','dnssec','spf','dmarc','dkim','headers','csp','tls','tls-expiry') then continue; end if;
    previous:=prior->'controls'->control.key;
    current_state:=control.value->>'state';
    if current_state not in ('ok','monitoring','warning','pending') then continue; end if;
    last_observed:=previous->>'lastObserved';
    resolved:=(previous->>'resolvedAt')::timestamptz;
    heading:=(control.value->>'label') || ' · ' || host;
    old_label:=case control.key when 'dnssec' then 'DNSSEC sin delegación firmada'
      when 'dmarc' then 'Autenticación de correo incompleta' else control.value->>'label' end;
    select id into open_alert from public.cvstudio_brand_records a where kind='alert' and data->>'source'='Monitoreo web'
      and coalesce(data->>'status','Pendiente') not in ('Resuelta','Descartada')
      and a.data->>'heading' in (heading,old_label || ' · ' || host)
    order by created_at desc limit 1;
    if current_state in ('ok','monitoring') then
      if open_alert is not null then
        resolved:=clock_timestamp();
        update public.cvstudio_brand_records set data=data || jsonb_build_object(
          'status','Resuelta','resolvedAt',resolved,'resolution','Verificada automáticamente en el dominio')
        where id=open_alert;
      elsif last_observed='warning' then resolved:=clock_timestamp();
      end if;
      last_observed:=current_state;
    elsif current_state='warning' then
      if open_alert is null and last_observed is distinct from 'warning' then
        perform cvstudio_brand_private.monitor_alert(host,control.value->>'label',job,
          case when control.key in ('redirect','dmarc','tls') then 'Alto' else 'Medio' end,
          left(control.value->>'evidence',400));
      end if;
      resolved:=null;
      last_observed:='warning';
    end if;
    output:=output || jsonb_build_object(control.key,control.value || jsonb_build_object(
      'lastObserved',last_observed,'resolvedAt',resolved,'checkedAt',clock_timestamp()));
  end loop;
  return output;
end
$$;
revoke all on function cvstudio_brand_private.web_control_status(text,uuid,jsonb,jsonb) from public,anon,authenticated;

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

-- Este selector ya tiene una clave pública verificada. Conservar los existentes.
update public.cvstudio_web_targets
set dkim_selectors=array_append(dkim_selectors,'resend'),next_security=now(),next_web=now()
where hostname='cvstudio.com.ar' and not ('resend'=any(dkim_selectors));

commit;
