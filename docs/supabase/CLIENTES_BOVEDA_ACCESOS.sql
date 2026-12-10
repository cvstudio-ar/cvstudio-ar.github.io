begin;
create table cvstudio_brand_private.client_credential_owner (
  only_owner boolean primary key default true check (only_owner),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
insert into cvstudio_brand_private.client_credential_owner(user_id)
select user_id from cvstudio_brand_private.administrators
where (select count(*) from cvstudio_brand_private.administrators)=1;

create table cvstudio_brand_private.client_credentials (
  id uuid primary key,
  target_id uuid not null references public.cvstudio_web_targets(id) on delete cascade,
  fields jsonb not null check (jsonb_typeof(fields)='object' and octet_length(fields::text)<12000),
  sealed jsonb not null check (jsonb_typeof(sealed)='object' and octet_length(sealed::text)<12000),
  updated_at timestamptz not null default now(),
  revision integer not null default 1
);
create index client_credentials_project on cvstudio_brand_private.client_credentials(target_id);
create table cvstudio_brand_private.client_credential_limits (
  actor uuid primary key references auth.users(id) on delete cascade,
  since timestamptz not null,
  attempts integer not null
);
alter table cvstudio_brand_private.client_credential_owner enable row level security;
alter table cvstudio_brand_private.client_credentials enable row level security;
alter table cvstudio_brand_private.client_credential_limits enable row level security;
revoke all on cvstudio_brand_private.client_credential_owner,cvstudio_brand_private.client_credentials,
  cvstudio_brand_private.client_credential_limits from public,anon,authenticated,service_role;

create function cvstudio_brand_private.client_credential_context()
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('actor',u.id,'session',auth.jwt()->>'session_id','email',u.email)
  from cvstudio_brand_private.client_credential_owner o join auth.users u on u.id=o.user_id
  where u.id=(select auth.uid()) and (select cvstudio_brand_private.is_owner())
$$;
revoke all on function cvstudio_brand_private.client_credential_context() from public,anon,authenticated,service_role;
grant execute on function cvstudio_brand_private.client_credential_context() to authenticated;
create function public.cvstudio_client_credential_context() returns jsonb
language sql stable security invoker set search_path='' as $$select cvstudio_brand_private.client_credential_context()$$;
revoke all on function public.cvstudio_client_credential_context() from public,anon,authenticated,service_role;
grant execute on function public.cvstudio_client_credential_context() to authenticated;

create function cvstudio_brand_private.client_credential_operation(
  actor_id uuid, session_id uuid, target uuid, item uuid, action text, fields jsonb, envelope jsonb, expected integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  record_row cvstudio_brand_private.client_credentials%rowtype;
  rate integer;
  project record;
begin
  if not exists(select 1 from cvstudio_brand_private.client_credential_owner o
    join cvstudio_brand_private.administrators a on a.user_id=o.user_id
    join auth.sessions s on s.user_id=o.user_id
    where o.user_id=actor_id and s.id=session_id and (s.not_after is null or s.not_after>now()))
  then raise insufficient_privilege; end if;
  select id,archived_at into strict project from public.cvstudio_web_targets
    where id=target and site_url is not null for key share;
  if action='list' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'fields',c.fields,'updated_at',c.updated_at,'revision',c.revision)
      order by c.updated_at desc) from cvstudio_brand_private.client_credentials c where c.target_id=target),'[]'::jsonb);
  end if;
  if project.archived_at is not null then raise insufficient_privilege; end if;

  if action='rate' then
    insert into cvstudio_brand_private.client_credential_limits as l(actor,since,attempts) values(actor_id,now(),1)
    on conflict(actor) do update set
      attempts=case when l.since<=now()-interval '5 minutes' then 1 else least(l.attempts+1,11) end,
      since=case when l.since<=now()-interval '5 minutes' then now() else l.since end
    returning attempts into rate;
    return to_jsonb(rate<=10);
  end if;

  select * into record_row from cvstudio_brand_private.client_credentials where id=item and target_id=target for update;
  if action in ('seal-read','audit-reveal','audit-copy') then
    if not found then raise no_data_found; end if;
    if action='seal-read' then return record_row.sealed || jsonb_build_object('revision',record_row.revision); end if;
    if expected is distinct from record_row.revision then raise serialization_failure; end if;
  elsif action='delete' then
    if not found then raise no_data_found; end if;
    if expected is distinct from record_row.revision then raise serialization_failure; end if;
    delete from cvstudio_brand_private.client_credentials where id=item and target_id=target;
  elsif action='save' then
    if item is null or jsonb_typeof(fields) is distinct from 'object'
      or fields - array['name','category','url','username','email','holder','notes'] <> '{}'::jsonb
      or exists(select 1 from jsonb_each(fields) p where jsonb_typeof(p.value)<>'string')
      or length(btrim(coalesce(fields->>'name',''))) not between 1 and 120
      or coalesce(fields->>'holder','') not in ('CVStudio','Cliente')
      or coalesce(fields->>'category','') not in ('Panel administrativo','Cloudflare','GitHub','Supabase','NIC Argentina','Correo electrónico','Otros servicios')
      or (envelope is not null and (coalesce(envelope->>'kid','') !~ '^v[0-9]{1,5}$'
        or coalesce(envelope->>'iv','') !~ '^[A-Za-z0-9+/]{16}$'
        or coalesce(envelope->>'data','') !~ '^[A-Za-z0-9+/]+=*$'))
    then raise invalid_parameter_value; end if;
    if expected is null then
      -- Serializes the per-project record limit without involving unrelated clients.
      perform pg_advisory_xact_lock(hashtextextended(target::text,885418));
      if envelope is null or (select count(*) from cvstudio_brand_private.client_credentials where target_id=target)>=100
        then raise invalid_parameter_value; end if;
      insert into cvstudio_brand_private.client_credentials(id,target_id,fields,sealed) values(item,target,fields,envelope);
    else
      if record_row.id is null then raise no_data_found; end if;
      if expected is distinct from record_row.revision then raise serialization_failure; end if;
      update cvstudio_brand_private.client_credentials set fields=client_credential_operation.fields,
        sealed=coalesce(envelope,sealed),updated_at=now(),revision=revision+1 where id=item and target_id=target;
    end if;
  else
    raise invalid_parameter_value;
  end if;
  insert into public.cvstudio_brand_log(actor,action,record_id,kind) values(actor_id,
    case client_credential_operation.action when 'audit-reveal' then 'Bóveda: revelación autorizada'
      when 'audit-copy' then 'Bóveda: copia autorizada' when 'save' then 'Bóveda: acceso guardado'
      when 'delete' then 'Bóveda: acceso eliminado' end,item,'client-credential');
  return 'true'::jsonb;
end
$$;
revoke all on function cvstudio_brand_private.client_credential_operation(uuid,uuid,uuid,uuid,text,jsonb,jsonb,integer)
  from public,anon,authenticated,service_role;
grant execute on function cvstudio_brand_private.client_credential_operation(uuid,uuid,uuid,uuid,text,jsonb,jsonb,integer)
  to service_role;
create function public.cvstudio_client_credential_operation(
  actor_id uuid, session_id uuid, target uuid, item uuid, action text, fields jsonb, envelope jsonb, expected integer
) returns jsonb language sql security invoker set search_path='' as $$
  select cvstudio_brand_private.client_credential_operation(actor_id,session_id,target,item,action,fields,envelope,expected)
$$;
revoke all on function public.cvstudio_client_credential_operation(uuid,uuid,uuid,uuid,text,jsonb,jsonb,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.cvstudio_client_credential_operation(uuid,uuid,uuid,uuid,text,jsonb,jsonb,integer)
  to service_role;
commit;
