alter function public.cvstudio_demo_release_register(text,text,text,uuid,bigint,integer,text)
  set schema cvstudio_brand_private;
alter function cvstudio_brand_private.cvstudio_demo_release_register(text,text,text,uuid,bigint,integer,text)
  security definer;
revoke all on function cvstudio_brand_private.cvstudio_demo_release_register(text,text,text,uuid,bigint,integer,text)
  from public,anon,authenticated;
grant execute on function cvstudio_brand_private.cvstudio_demo_release_register(text,text,text,uuid,bigint,integer,text)
  to service_role;

create function public.cvstudio_demo_release_register(
  demo_slug text, demo_name text, source_commit text, worker_version uuid,
  run_id bigint, run_attempt integer, release_commit text
) returns boolean language sql security invoker set search_path=''
as $$
  select cvstudio_brand_private.cvstudio_demo_release_register(
    demo_slug,demo_name,source_commit,worker_version,run_id,run_attempt,release_commit
  )
$$;
revoke all on function public.cvstudio_demo_release_register(text,text,text,uuid,bigint,integer,text) from public,anon,authenticated;
grant execute on function public.cvstudio_demo_release_register(text,text,text,uuid,bigint,integer,text) to service_role;
