begin;

alter table public.cvstudio_brand_records drop constraint cvstudio_brand_records_kind_check;
alter table public.cvstudio_brand_records add constraint cvstudio_brand_records_kind_check
  check (kind in ('brand','movement','deadline','alert','document','privacy','watch','incident','infrastructure','audit','settings','bulletin','defense','defenseEvent'));

create unique index cvstudio_brand_bulletin_number on public.cvstudio_brand_records((data->>'number')) where kind='bulletin';
create unique index cvstudio_brand_watch_act_class on public.cvstudio_brand_records((data->>'act'),(data->>'class'))
  where kind='watch' and data->>'origin'='inpi-bulletin';
create unique index cvstudio_brand_defense_watch on public.cvstudio_brand_records((data->>'watchId'))
  where kind='defense' and data ? 'watchId';
create unique index cvstudio_brand_defense_incident on public.cvstudio_brand_records((data->>'incidentId'))
  where kind='defense' and data ? 'incidentId';

create function cvstudio_brand_private.save_bulletin(bulletin jsonb, candidates jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $watch$
declare
  issue text := bulletin->>'number';
  publication date;
  official_source text := 'Boletín INPI n.º ' || issue;
  item jsonb;
  item_date date;
  candidate_act text;
  candidate_class text;
  candidate_title text;
  watch_id uuid;
  case_id uuid;
  watch_data jsonb;
  own_act text;
  added integer := 0;
  cases integer := 0;
begin
  if not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  if jsonb_typeof(bulletin) is distinct from 'object' or octet_length(bulletin::text)>1000
    or issue is null or issue !~ '^[0-9]{3,7}$'
    or coalesce(bulletin->>'published','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or jsonb_typeof(candidates) is distinct from 'array' or octet_length(candidates::text)>1000000
  then raise invalid_parameter_value; end if;
  if jsonb_array_length(candidates)>200 or coalesce(bulletin->>'entries','') !~ '^[1-9][0-9]{0,4}$'
    or coalesce(bulletin->>'pages','') !~ '^[1-9][0-9]{0,2}$'
    or coalesce(bulletin->>'readable','') !~ '^[0-9]{1,3}$' or coalesce(bulletin->>'watched','') !~ '^[0-9]{1,5}$'
    or coalesce(bulletin->>'unnamed','') !~ '^[0-9]{1,5}$'
  then raise invalid_parameter_value; end if;
  if (bulletin->>'pages')::int>450 or (bulletin->>'readable')::int>(bulletin->>'pages')::int
    or (bulletin->>'watched')::int>(bulletin->>'entries')::int or (bulletin->>'unnamed')::int>(bulletin->>'watched')::int
    or jsonb_array_length(candidates)>(bulletin->>'watched')::int
  then raise invalid_parameter_value; end if;
  publication := (bulletin->>'published')::date;
  select data->>'act' into own_act from public.cvstudio_brand_records where kind='brand';

  insert into public.cvstudio_brand_records as stored(kind,data)
  values ('bulletin',jsonb_build_object('title',official_source,'number',issue,'date',publication,'pages',(bulletin->>'pages')::int,
    'readable',(bulletin->>'readable')::int,'entries',(bulletin->>'entries')::int,'watched',(bulletin->>'watched')::int,
    'unnamed',(bulletin->>'unnamed')::int,'matches',jsonb_array_length(candidates)))
  on conflict ((data->>'number')) where kind='bulletin' do update set data=excluded.data
  where stored.data->>'date'=excluded.data->>'date';
  if not found then raise invalid_parameter_value; end if;

  for item in select value from jsonb_array_elements(candidates) loop
    candidate_act := item->>'act';
    candidate_class := item->>'class';
    candidate_title := btrim(item->>'title');
    if jsonb_typeof(item) is distinct from 'object' or coalesce(candidate_act,'') !~ '^[0-9]{6,10}$'
      or coalesce(candidate_class,'') !~ '^([1-9]|[1-3][0-9]|4[0-5])$'
      or coalesce(length(candidate_title),0) not between 1 and 200
      or coalesce(item->>'published','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or coalesce(item->>'risk','') not in ('Medio','Alto','Crítico')
      or coalesce(length(item->>'variant'),0) not between 1 and 100
      or length(coalesce(item->>'services',''))>2400 or length(coalesce(item->>'reason','')) not between 1 and 450
      or jsonb_typeof(item->'servicesPartial') is distinct from 'boolean'
    then raise invalid_parameter_value; end if;
    if candidate_act = own_act then continue; end if;
    item_date := (item->>'published')::date;
    watch_data := jsonb_build_object('title',candidate_title,'class',candidate_class,
      'source',official_source || ' · Acta ' || candidate_act,'origin','inpi-bulletin','bulletin',issue,
      'act',candidate_act,'published',item_date,'opposition',item_date+30,'risk',item->>'risk',
      'variant',item->>'variant','reason',item->>'reason','notes',coalesce(item->>'services',''),
      'servicesPartial',(item->>'servicesPartial')::boolean);
    insert into public.cvstudio_brand_records(kind,data) values ('watch',watch_data)
    on conflict do nothing returning id into watch_id;
    if not found then continue; end if;
    added := added+1;

    insert into public.cvstudio_brand_records(kind,data)
    values ('defense',watch_data || jsonb_build_object('watchId',watch_id,'type','Oposición marcaria','status','Pendiente'))
    returning id into case_id;
    cases := cases+1;
    insert into public.cvstudio_brand_records(kind,data)
    values ('alert',jsonb_build_object('title','Vigilancia marcaria · ' || left(candidate_title,155) || ' · Acta ' ||
      candidate_act || ' · Clase ' || candidate_class,'status','Pendiente','risk',item->>'risk','watchId',watch_id,
      'caseId',case_id,'source',official_source,'notes',item->>'reason'))
    on conflict do nothing;
  end loop;
  return jsonb_build_object('number',issue,'added',added,'cases',cases,'matches',jsonb_array_length(candidates));
end
$watch$;
revoke all on function cvstudio_brand_private.save_bulletin(jsonb,jsonb) from public,anon,authenticated;
grant execute on function cvstudio_brand_private.save_bulletin(jsonb,jsonb) to authenticated;

create function public.cvstudio_brand_save_bulletin(bulletin jsonb, candidates jsonb) returns jsonb
language sql security invoker set search_path = '' as $$
  select cvstudio_brand_private.save_bulletin(bulletin,candidates)
$$;
revoke all on function public.cvstudio_brand_save_bulletin(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.cvstudio_brand_save_bulletin(jsonb,jsonb) to authenticated;
commit;
