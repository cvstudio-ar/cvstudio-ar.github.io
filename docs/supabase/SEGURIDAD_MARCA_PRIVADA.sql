-- Esquema del módulo. La lista de acceso y la ficha se cargan por separado en el servidor.
begin;

create schema if not exists cvstudio_brand_private;
revoke all on schema cvstudio_brand_private from public, anon, authenticated;
grant usage on schema cvstudio_brand_private to authenticated;
create table cvstudio_brand_private.administrators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table cvstudio_brand_private.administrators enable row level security;
revoke all on cvstudio_brand_private.administrators from public, anon, authenticated;

-- La función consulta una lista de UUID mantenida fuera de la API y comprueba
-- que la sesión siga abierta. No confía en el correo ni en user_metadata.
create function cvstudio_brand_private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.cvstudio_is_owner()) and exists (
    select 1 from cvstudio_brand_private.administrators a
    join auth.sessions s on s.user_id = a.user_id
    where a.user_id = auth.uid() and s.id::text = (auth.jwt()->>'session_id')
      and (s.not_after is null or s.not_after > now())
  )
$$;
revoke all on function cvstudio_brand_private.is_owner() from public, anon, authenticated;
grant execute on function cvstudio_brand_private.is_owner() to authenticated;

create function public.cvstudio_brand_access() returns boolean
language sql stable security invoker set search_path = '' as $$
  select cvstudio_brand_private.is_owner()
$$;
revoke all on function public.cvstudio_brand_access() from public, anon, authenticated;
grant execute on function public.cvstudio_brand_access() to authenticated;

create table public.cvstudio_brand_records (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('brand','movement','deadline','alert','document','privacy','watch','incident','infrastructure','audit','settings')),
  data jsonb not null check (
    jsonb_typeof(data) = 'object' and octet_length(data::text) <= 25000
    and data ? 'title' and jsonb_typeof(data->'title') = 'string' and length(btrim(data->>'title')) between 1 and 240
    and (not data ? 'status' or jsonb_typeof(data->'status') = 'string')
    and (not data ? 'date' or (data->>'date') ~ '^\d{4}-\d{2}-\d{2}$')
    and (kind <> 'deadline' or (data ?& array['date','source'] and (data->>'date')::date is not null and length(btrim(data->>'source')) > 0))
    and (kind <> 'brand' or not data ? 'status' or length(btrim(coalesce(data->>'source',''))) > 0)
  ),
  file jsonb check ((kind = 'document') = (file is not null) and (file is null or (
    jsonb_typeof(file) = 'object' and file ?& array['name','mime','size','sha256']
    and jsonb_typeof(file->'name') = 'string' and jsonb_typeof(file->'mime') = 'string'
    and jsonb_typeof(file->'size') = 'number' and jsonb_typeof(file->'sha256') = 'string'
    and file->>'mime' in ('application/pdf','image/jpeg','image/png','image/webp','text/plain')
    and (file->>'size')::bigint between 1 and 10485760
    and (file->>'sha256') ~ '^[0-9a-f]{64}$' and length(file->>'name') between 1 and 160
  ))),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index cvstudio_brand_one_record on public.cvstudio_brand_records(kind) where kind in ('brand','settings');
create unique index cvstudio_brand_unique_alert on public.cvstudio_brand_records(lower(btrim(data->>'title'))) where kind = 'alert';
create unique index cvstudio_brand_unique_watch on public.cvstudio_brand_records(lower(btrim(data->>'title')), coalesce(data->>'class',''), lower(coalesce(data->>'source',''))) where kind = 'watch';
create index cvstudio_brand_records_updated on public.cvstudio_brand_records(updated_at desc);

create table public.cvstudio_brand_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  record_id uuid,
  kind text,
  created_at timestamptz not null default now()
);
create index cvstudio_brand_log_recent on public.cvstudio_brand_log(created_at desc);

alter table public.cvstudio_brand_records enable row level security;
alter table public.cvstudio_brand_log enable row level security;
revoke all on public.cvstudio_brand_records, public.cvstudio_brand_log from public, anon, authenticated;
grant select on public.cvstudio_brand_records, public.cvstudio_brand_log to authenticated;
grant insert(id, kind, data, file), update(data) on public.cvstudio_brand_records to authenticated;
create policy brand_records_read on public.cvstudio_brand_records for select to authenticated
using ((select cvstudio_brand_private.is_owner()));
create policy brand_records_add on public.cvstudio_brand_records for insert to authenticated
with check ((select cvstudio_brand_private.is_owner()));
create policy brand_records_edit on public.cvstudio_brand_records for update to authenticated
using ((select cvstudio_brand_private.is_owner())) with check ((select cvstudio_brand_private.is_owner()));
create policy brand_log_read on public.cvstudio_brand_log for select to authenticated
using ((select cvstudio_brand_private.is_owner()));

create function cvstudio_brand_private.set_updated_at() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end
$$;
revoke all on function cvstudio_brand_private.set_updated_at() from public, anon, authenticated;
create trigger cvstudio_brand_records_timestamp before update on public.cvstudio_brand_records
for each row execute function cvstudio_brand_private.set_updated_at();

create function cvstudio_brand_private.log_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.cvstudio_brand_log(actor, action, record_id, kind)
  values (auth.uid(), case when tg_op = 'INSERT' then 'Creación de registro' else 'Modificación de registro' end, new.id, new.kind);
  if new.kind = 'movement' and new.data->>'type' not in ('Consulta exitosa','Otro movimiento') then
    insert into public.cvstudio_brand_records(kind,data)
    values ('alert', jsonb_build_object(
      'title', left((new.data->>'type') || ' · ' || (new.data->>'date') || ' · ' || (new.data->>'title'),240),
      'risk', case when new.data->>'type' in ('Oposición','Notificación','Error de consulta') then 'Alto' else 'Medio' end,
      'status','Pendiente','notes','Generada a partir de un movimiento del expediente.'
    )) on conflict do nothing;
  end if;
  return new;
end
$$;
revoke all on function cvstudio_brand_private.log_write() from public, anon, authenticated;
create trigger cvstudio_brand_records_history after insert or update on public.cvstudio_brand_records
for each row execute function cvstudio_brand_private.log_write();

create function cvstudio_brand_private.record_event(event_action text, item_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare item_kind text;
begin
  if not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  if event_action not in ('Ingreso al módulo','Vista previa de documento','Descarga de documento','Exportación de informe')
    or event_action is null then raise invalid_parameter_value; end if;
  if item_id is not null then
    select kind into item_kind from public.cvstudio_brand_records where id = item_id;
    if not found then raise invalid_parameter_value; end if;
  end if;
  if event_action in ('Vista previa de documento','Descarga de documento') and item_kind is distinct from 'document'
    then raise invalid_parameter_value; end if;
  insert into public.cvstudio_brand_log(actor,action,record_id,kind) values (auth.uid(),event_action,item_id,item_kind);
end
$$;
revoke all on function cvstudio_brand_private.record_event(text,uuid) from public, anon, authenticated;
grant execute on function cvstudio_brand_private.record_event(text,uuid) to authenticated;

create function public.cvstudio_brand_event(event_action text,item_id uuid default null) returns void
language sql security invoker set search_path = '' as $$
  select cvstudio_brand_private.record_event(event_action,item_id)
$$;
revoke all on function public.cvstudio_brand_event(text,uuid) from public, anon, authenticated;
grant execute on function public.cvstudio_brand_event(text,uuid) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('cvstudio-marca-privada','cvstudio-marca-privada',false,10485760,
  array['application/pdf','image/jpeg','image/png','image/webp','text/plain']);

-- Restrictivas para que una política permisiva existente no conceda acceso por accidente.
create policy brand_storage_anon_boundary on storage.objects as restrictive for all to anon
using (bucket_id <> 'cvstudio-marca-privada') with check (bucket_id <> 'cvstudio-marca-privada');
create policy brand_storage_auth_boundary on storage.objects as restrictive for all to authenticated
using (bucket_id <> 'cvstudio-marca-privada' or (select cvstudio_brand_private.is_owner()))
with check (bucket_id <> 'cvstudio-marca-privada' or (select cvstudio_brand_private.is_owner()));
create policy brand_storage_read on storage.objects for select to authenticated
using (bucket_id = 'cvstudio-marca-privada' and (select cvstudio_brand_private.is_owner()));
create policy brand_storage_no_replace on storage.objects as restrictive for update to public
using (bucket_id <> 'cvstudio-marca-privada') with check (bucket_id <> 'cvstudio-marca-privada');
create policy brand_storage_upload on storage.objects for insert to authenticated
with check (bucket_id = 'cvstudio-marca-privada' and (select cvstudio_brand_private.is_owner())
  and name ~ '^[0-9a-f-]{36}/original$');
create policy brand_storage_path on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'cvstudio-marca-privada' or name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/original$');
create policy brand_storage_rollback on storage.objects for delete to authenticated
using (bucket_id = 'cvstudio-marca-privada' and (select cvstudio_brand_private.is_owner()));
create policy brand_storage_keep_registered on storage.objects as restrictive for delete to authenticated
using (bucket_id <> 'cvstudio-marca-privada' or not exists (
  select 1 from public.cvstudio_brand_records r where r.id::text || '/original' = name
));

commit;
