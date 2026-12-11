create or replace function cvstudio_brand_private.save_web_client(target uuid, payload jsonb, command text)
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
      and archived_at is null and id is distinct from target
      and commercial_demo=coalesce(current_target.commercial_demo,false))
      >= (case when current_target.commercial_demo then 1 else 4 end) then
    if current_target.commercial_demo then
      raise exception 'La cola de clientes tiene un cupo para demos heredadas. Las demos de Master usan su propia cola.';
    end if;
    raise exception 'Se alcanzó el límite de cuatro sitios de clientes confirmados con monitoreo activo.';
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

create or replace function cvstudio_brand_private.convert_development(target uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  project public.cvstudio_developments%rowtype;
  existing uuid;
  matching uuid[];
  website text;
  public_key text;
  metadata jsonb;
  monitored_by_master boolean;
  previous public.cvstudio_web_targets%rowtype;
begin
  if not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(470105);
  select * into strict project from public.cvstudio_developments where id=target for update;
  if project.archived_at is not null or project.commercial_status='archivado' then
    raise exception 'Desarchivá el desarrollo antes de confirmar la contratación.';
  end if;
  if project.commercial_status in ('contratado','definitivo','activo') then return project.client_target_id; end if;
  monitored_by_master:=exists(select 1 from cvstudio_brand_private.demo_monitor_active() m
    where m.project_id=target and m.endpoint='public');
  website:=btrim(project.public_url);
  if website ~ '^https://[a-z0-9.-]+$' then website:=website||'/'; end if;
  if website='' and project.client_target_id is null then
    raise exception 'Guardá primero una URL pública HTTPS autorizada.';
  end if;
  existing:=project.client_target_id;
  if existing is null then
    public_key:=regexp_replace(regexp_replace(website,'^https?://(www\.)?',''),'/+$','');
    select array_agg(id order by id) into matching from public.cvstudio_web_targets
    where site_url is not null and regexp_replace(regexp_replace(site_url,'^https?://(www\.)?',''),'/+$','')=public_key;
    if cardinality(matching)>1 then
      raise exception 'Hay varias fichas para esa URL. Identificá la ficha correcta antes de convertir.';
    end if;
    existing:=matching[1];
  end if;
  if existing is null then
    metadata:=jsonb_strip_nulls(jsonb_build_object('name',left(project.name,120),
      'admin',nullif(project.admin_url,''),'hosting',nullif(left(project.hosting,300),''),
      'repo',case when project.repository ~ '^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?$' then project.repository end));
    existing:=(cvstudio_brand_private.save_web_client(null,jsonb_build_object(
      'site_url',website,'client',metadata,'authorized',true,'enabled',not monitored_by_master),'save')->>'id')::uuid;
  end if;
  if exists(select 1 from public.cvstudio_developments where client_target_id=existing and id<>target) then
    raise exception 'La ficha de Clientes ya está vinculada a otro desarrollo.';
  end if;
  select * into strict previous from public.cvstudio_web_targets where id=existing for update;
  if previous.archived_at is not null then raise exception 'Restaurá la ficha de Clientes antes de convertir el desarrollo.'; end if;
  if (not monitored_by_master or previous.enabled) and
    (select count(*) from public.cvstudio_web_targets t where t.site_url is not null and t.enabled
      and t.archived_at is null and not t.commercial_demo and t.id<>existing)>=4 then
    raise exception 'Se alcanzó el límite de cuatro sitios de clientes confirmados con monitoreo activo.';
  end if;
  update public.cvstudio_web_targets
    set commercial_demo=false,
      enabled=previous.enabled or not monitored_by_master,
      next_web=case when not previous.enabled and not monitored_by_master then now() else next_web end
    where id=existing;
  if not previous.enabled and not monitored_by_master then
    perform cvstudio_brand_private.enqueue_web_scope(existing,true,'client');
  end if;
  update public.cvstudio_developments set client_target_id=existing,commercial_status='contratado' where id=target
    and commercial_status not in ('contratado','definitivo','activo');
  return existing;
end
$$;
