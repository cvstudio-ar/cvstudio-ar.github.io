
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create table fit_private.push_devices (
  endpoint text primary key check(length(endpoint) between 20 and 1024),
  owner uuid not null references auth.users(id) on delete cascade,
  subscription jsonb not null check(jsonb_typeof(subscription)='object'),
  categories text[] not null default '{plans,progress,questions,billing,messages,activity}',
  updated_at timestamptz not null default clock_timestamp(),
  tested_at timestamptz
);
create index fit_push_devices_owner on fit_private.push_devices(owner);
create table fit_private.push_tasks (
  event_key text not null,
  recipient uuid not null references auth.users(id) on delete cascade,
  category text not null,
  destination text not null,
  created_at timestamptz not null default now(),
  attempts smallint not null default 0,
  retry_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key(event_key,recipient)
);
create index fit_push_pending on fit_private.push_tasks(retry_at) where finished_at is null;
alter table fit_private.push_devices enable row level security;
alter table fit_private.push_tasks enable row level security;
revoke all on fit_private.push_devices,fit_private.push_tasks from public,anon,authenticated;

create function fit_private.push_enqueue(p_key text,p_recipient uuid,p_category text,p_destination text) returns void
language sql security definer set search_path='' as $$
  insert into fit_private.push_tasks(event_key,recipient,category,destination)
  select p_key,p_recipient,p_category,p_destination
  where exists(select 1 from fit_private.push_devices d where d.owner=p_recipient and p_category=any(d.categories))
  on conflict do nothing
$$;
create function fit_private.push_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  is_coach boolean:=exists(select 1 from public.fit_coaches where user_id=new.recipient);
  role_path text;
  message_key text:=lower(new.message);
  category text;
  section text;
begin
  role_path:=case when is_coach then 'entrenador' else 'alumno' end;
  case
    when message_key like '%mensaje nuevo%' then category:='messages';section:='messages';
    when message_key like '%cuestionario%' or message_key like '%activó su acceso%' then
      category:='questions';section:=case when is_coach then 'inbox' else 'questionnaires' end;
    when message_key like '%control%' or message_key like '%fotografías%' then category:='progress';section:='progress';
    when message_key like '%pago%' or message_key like '%vencimiento%' or message_key like '%solicitud de plan%' then
      category:='billing';section:='commerce';
    when message_key like '%planificación%' or message_key like '%suspendió un plan%' then
      category:='plans';
      select case p.kind when 'training' then 'training' when 'nutrition' then 'nutrition' else 'supplements' end into section
        from public.fit_plans p where p.student_id=new.student_id order by p.created_at desc,p.revision desc limit 1;
      section:=coalesce(section,'training');
    else category:='activity';section:='calendar';
  end case;
  perform fit_private.push_enqueue('notification:'||new.id,new.recipient,category,role_path||'/?aviso='||section);
  return null;
end $$;
create trigger fit_push_notices after insert on public.fit_notifications
for each row execute function fit_private.push_notice();

create function fit_private.push_due() returns void
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  perform fit_private.push_enqueue('event:'||e.id||':'||e.scheduled_at,r.uid,
      case when e.kind in ('checkin','measurement','photo') then 'progress' else 'activity' end,
      r.route||'/?aviso='||case when e.kind in ('checkin','measurement','photo') then 'progress' else 'calendar' end)
    from public.fit_events e join public.fit_students s on s.id=e.student_id
    cross join lateral (values(s.coach_id,'entrenador'),(s.user_id,'alumno')) r(uid,route)
    where e.status='pending' and e.reminder and s.status='active'
      and e.scheduled_at>now() and e.scheduled_at<=now()+interval '1 day';
  perform fit_private.push_enqueue('payment:'||p.id||':'||p.due_on,r.uid,'billing',r.route||'/?aviso=commerce')
    from public.fit_payments p join public.fit_students s on s.id=p.student_id
    cross join lateral (values(s.coach_id,'entrenador'),(s.user_id,'alumno')) r(uid,route)
    where p.cancelled_at is null and s.status='active' and p.due_on between today and today+3;
  perform fit_private.push_enqueue('plan:'||p.series_id||':'||p.ends_on,r.uid,'plans',r.route||'/?aviso='||p.kind)
    from (select distinct on (series_id) series_id,student_id,status,ends_on,kind from public.fit_plans
      where student_id is not null and starts_on<=today and status in ('assigned','suspended')
      order by series_id,revision desc) p
    join public.fit_students s on s.id=p.student_id
    cross join lateral (values(s.coach_id,'entrenador'),(s.user_id,'alumno')) r(uid,route)
    where p.status='assigned' and p.ends_on between today and today+3 and s.status='active';
end $$;

create function fit_private.push_service(p_action text,p_user uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  saved jsonb;
  endpoint_ text:=p_data->>'endpoint';
  cats text[];
  device fit_private.push_devices;
begin
  if p_action in ('config','install') then
    if p_action='install' then
      perform pg_advisory_xact_lock(hashtextextended('fede-fit/push-config',0));
    end if;
    select decrypted_secret::jsonb into saved from vault.decrypted_secrets where name='fede_fit_vapid_v1';
    if saved is null and p_action='install' then
      perform vault.create_secret(p_data::text,'fede_fit_vapid_v1','FEDE FIT Web Push material');
      saved:=p_data;
    end if;
    return saved;
  elsif p_action='dispatch' then
    with claim as (
      select event_key,recipient from fit_private.push_tasks where finished_at is null
        and retry_at<=now() and created_at>now()-interval '24 hours' and attempts<3
      order by retry_at,event_key limit 20 for update skip locked
    ), leased as (
      update fit_private.push_tasks t set retry_at=now()+interval '7 minutes',attempts=attempts+1
        from claim c where (c.event_key,c.recipient)=(t.event_key,t.recipient)
        returning t.event_key,t.recipient,t.category,t.destination
    )
    select coalesce(jsonb_agg(to_jsonb(l)||jsonb_build_object('devices',coalesce(
      (select jsonb_agg(d.subscription) from fit_private.push_devices d where d.owner=l.recipient and l.category=any(d.categories)),'[]'::jsonb))),
      '[]'::jsonb) into saved from leased l;
    return saved;
  elsif p_action='complete' then
    update fit_private.push_tasks set finished_at=clock_timestamp()
      where event_key=p_data->>'key' and recipient=p_user;
  elsif p_action='expired' then
    delete from fit_private.push_devices where endpoint=endpoint_;
  else
    if p_user is null or exists(select 1 from public.fit_staff s where s.user_id=p_user and (not s.enabled or s.archived_at is not null or s.must_change))
      or not (exists(select 1 from public.fit_coaches where user_id=p_user)
      or exists(select 1 from public.fit_students where user_id=p_user and status in ('active','evaluation','paused'))) then
      raise exception 'Acceso no disponible para avisos.' using errcode='42501';
    end if;
    if p_action='subscribe' then
      perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
      if not exists(select 1 from fit_private.push_devices where endpoint=endpoint_ and owner=p_user)
        and (select count(*) from fit_private.push_devices where owner=p_user)>=8 then
        raise exception 'Desactivá un dispositivo antes de agregar otro.' using errcode='22023';
      end if;
      cats:=array(select distinct value from jsonb_array_elements_text(p_data->'categories') as value
        where value in ('plans','progress','questions','billing','messages','activity'));
      insert into fit_private.push_devices(endpoint,owner,subscription,categories)
        values(endpoint_,p_user,p_data->'subscription',cats)
        on conflict(endpoint) do update set subscription=excluded.subscription,categories=excluded.categories,updated_at=clock_timestamp()
        where fit_private.push_devices.owner=p_user;
      if not found then raise exception 'Desactivá los avisos de la otra cuenta en este navegador.' using errcode='22023'; end if;
    elsif p_action='unsubscribe' then
      delete from fit_private.push_devices where endpoint=endpoint_ and owner=p_user;
    elsif p_action='test' then
      update fit_private.push_devices set tested_at=clock_timestamp() where endpoint=endpoint_ and owner=p_user
        and (tested_at is null or tested_at<now()-interval '60 seconds') returning * into device;
      if not found then raise exception 'Activá este dispositivo o esperá un minuto entre pruebas.' using errcode='22023'; end if;
      return jsonb_build_object('device',device.subscription,'destination',case
        when exists(select 1 from public.fit_coaches where user_id=p_user) then 'entrenador/?aviso=notifications' else 'alumno/?aviso=notifications' end);
    elsif p_action='preferences' then
      return (select jsonb_build_object('categories',categories) from fit_private.push_devices where endpoint=endpoint_ and owner=p_user);
    else raise exception 'Acción no disponible.' using errcode='22023';
    end if;
  end if;
  return '{}'::jsonb;
end $$;

create function public.fit_push_service(p_action text,p_user uuid,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select fit_private.push_service(p_action,p_user,p_data) $$;

create function fit_private.push_cron() returns void
language plpgsql security definer set search_path='' as $$
declare config jsonb;
begin
  if not exists(select 1 from fit_private.push_devices) then return; end if;
  perform fit_private.push_due();
  if not exists(select 1 from fit_private.push_tasks where finished_at is null and retry_at<=now()
    and created_at>now()-interval '24 hours' and attempts<3) then return; end if;
  select decrypted_secret::jsonb into config from vault.decrypted_secrets where name='fede_fit_vapid_v1';
  if config is null then return; end if;
  perform net.http_post(url:=config->>'url',body:='{"action":"dispatch"}'::jsonb,
    headers:=jsonb_build_object('Content-Type','application/json','X-FIT-Job',config->>'job'),timeout_milliseconds:=7000);
end $$;

revoke all on function fit_private.push_enqueue(text,uuid,text,text),fit_private.push_notice(),fit_private.push_due(),
  fit_private.push_service(text,uuid,jsonb),public.fit_push_service(text,uuid,jsonb),fit_private.push_cron() from public,anon,authenticated;
grant usage on schema fit_private to service_role;
grant execute on function fit_private.push_service(text,uuid,jsonb),public.fit_push_service(text,uuid,jsonb) to service_role;
select cron.schedule('fede-fit-web-push','*/5 * * * *',$job$ select fit_private.push_cron() $job$);
