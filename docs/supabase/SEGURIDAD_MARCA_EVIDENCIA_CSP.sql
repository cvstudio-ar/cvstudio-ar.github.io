begin;

create or replace function cvstudio_brand_private.web_control_status(host text, job uuid, prior jsonb, observed jsonb)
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
    if control.key not in ('redirect','dns','dnssec','spf','dmarc','dkim','headers','permissions','csp','tls','tls-expiry') then continue; end if;
    previous:=prior->'controls'->control.key;
    current_state:=control.value->>'state';
    if current_state not in ('ok','monitoring','warning','pending') then continue; end if;
    last_observed:=previous->>'lastObserved';
    resolved:=(previous->>'resolvedAt')::timestamptz;
    heading:=(control.value->>'label') || ' · ' || host;
    old_label:=case control.key when 'dnssec' then 'DNSSEC sin delegación firmada'
      when 'dmarc' then 'Autenticación de correo incompleta' when 'csp' then 'CSP no observada' else control.value->>'label' end;
    select id into open_alert from public.cvstudio_brand_records a where kind='alert' and data->>'source'='Monitoreo web'
      and coalesce(data->>'status','Pendiente') not in ('Resuelta','Descartada')
      and (a.data->>'heading' in (heading,old_label || ' · ' || host)
        or (control.key='csp' and a.data->>'heading'='CSP en evaluación · ' || host))
    order by created_at desc limit 1;
    if current_state='monitoring' and control.key='csp' then
      if last_observed='ok' and open_alert is null then
        perform cvstudio_brand_private.monitor_alert(host,'CSP en evaluación',job,'Medio',
          left((control.value->>'evidence') || ' · La CSP de aplicación sigue pendiente.',400));
      elsif open_alert is not null then
        update public.cvstudio_brand_records set data=data || jsonb_build_object(
          'heading','CSP en evaluación · ' || host,
          'notes',left((control.value->>'evidence') || ' · La CSP de aplicación sigue pendiente.',400))
        where id=open_alert and (data->>'heading' is distinct from ('CSP en evaluación · ' || host)
          or data->>'notes' is distinct from left((control.value->>'evidence') || ' · La CSP de aplicación sigue pendiente.',400));
      end if;
      resolved:=null;
      last_observed:='monitoring';
    elsif current_state in ('ok','monitoring') then
      if open_alert is not null then
        resolved:=clock_timestamp();
        update public.cvstudio_brand_records set data=data || jsonb_build_object(
          'status','Resuelta','resolvedAt',resolved,'resolution','Verificada automáticamente en el dominio',
          'heading',case when control.key='csp' then 'CSP activa · ' || host
            when control.key='permissions' then 'Permissions-Policy verificada · ' || host else data->>'heading' end,
          'notes',left(control.value->>'evidence',400))
        where id=open_alert;
      elsif last_observed='warning' then resolved:=clock_timestamp();
      end if;
      last_observed:=current_state;
    elsif current_state='warning' then
      if open_alert is null and last_observed is distinct from 'warning' then
        perform cvstudio_brand_private.monitor_alert(host,control.value->>'label',job,
          case when control.key in ('redirect','dmarc','tls') then 'Alto' else 'Medio' end,
          left(control.value->>'evidence',400));
      elsif control.key='csp' and open_alert is not null then
        update public.cvstudio_brand_records set data=data || jsonb_build_object(
          'heading',heading,'notes',left(control.value->>'evidence',400))
        where id=open_alert and (data->>'heading' is distinct from heading
          or data->>'notes' is distinct from left(control.value->>'evidence',400));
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

-- Add the observed evidence to alerts already closed by a successful automatic check.
update public.cvstudio_brand_records a
set data=a.data || jsonb_build_object('heading','Permissions-Policy verificada · ' || t.hostname,
  'notes',t.last_security#>>'{controls,permissions,evidence}')
from public.cvstudio_web_targets t
where a.kind='alert' and a.data->>'source'='Monitoreo web'
  and a.data->>'heading'='Permissions-Policy no observada · ' || t.hostname
  and a.data->>'status'='Resuelta' and a.data->>'resolution'='Verificada automáticamente en el dominio'
  and t.last_security#>>'{controls,permissions,state}'='ok'
  and t.last_security#>>'{controls,permissions,evidence}' is not null;

commit;
