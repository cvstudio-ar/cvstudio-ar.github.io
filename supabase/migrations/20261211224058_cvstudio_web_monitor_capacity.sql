create or replace function cvstudio_brand_private.enqueue_web_scope(target uuid, manual boolean, scope text)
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
    and not exists(select 1 from public.cvstudio_web_checks pending
      where pending.target_id=t.id and pending.state in ('queued','running'))
    -- Four confirmed clients, one legacy demo and the institutional domain.
    order by t.next_web,t.id limit 6 for update skip locked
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
