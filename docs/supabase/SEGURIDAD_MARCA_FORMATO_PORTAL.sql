begin;

create or replace function cvstudio_brand_private.review_inpi(
  review_id uuid, source_name text, outcome_name text, observations jsonb, error_name text
) returns jsonb
language plpgsql security definer set search_path = '' as $inpi$
declare
  current_review public.cvstudio_brand_inpi_reviews%rowtype;
  brand public.cvstudio_brand_records%rowtype;
  observed record;
  observed_text text;
  prior_value jsonb;
  checked jsonb := '{}'::jsonb;
  delta jsonb := '{}'::jsonb;
  result_name text;
  completed timestamptz;
  review_day text;
  title_suffix text;
begin
  if not cvstudio_brand_private.is_owner() then raise insufficient_privilege; end if;
  if outcome_name = 'start' then
    if review_id is not null or source_name is null
      or source_name not in ('Expediente INPI','Boletín de Marcas','Notificaciones INPI')
    then raise invalid_parameter_value; end if;
    insert into public.cvstudio_brand_inpi_reviews(actor,source)
    values (auth.uid(),source_name) returning * into current_review;
    return jsonb_build_object('id',current_review.id,'outcome','pending');
  end if;

  select * into strict current_review from public.cvstudio_brand_inpi_reviews
  where id=review_id and actor=auth.uid() for update;
  if current_review.outcome <> 'pending' then
    return jsonb_build_object('id',current_review.id,'outcome',current_review.outcome);
  end if;
  if outcome_name is null or outcome_name not in ('observed','unavailable','error') then raise invalid_parameter_value; end if;
  if outcome_name = 'error' and (error_name is null or error_name not in ('Portal inaccesible','El portal requiere verificación o acceso','El expediente no apareció','La fuente devolvió un error','Otro problema de acceso'))
  then raise invalid_parameter_value; end if;
  if outcome_name = 'observed' then
    if observations is null or jsonb_typeof(observations) <> 'object' or octet_length(observations::text)>7000
      or observations='{}'::jsonb then raise invalid_parameter_value; end if;
    select * into strict brand from public.cvstudio_brand_records where kind='brand' for update;
    for observed in select key,value from jsonb_each(observations) loop
      if observed.key not in ('act','title','class','type','filed','location','notices','status','examination','published','bulletin','oppositionStart','oppositionEnd','oppositions',
        'observations','administrativeMovements','resolution','granted','registration','expires')
        or jsonb_typeof(observed.value)<>'string' then raise invalid_parameter_value; end if;
      observed_text:=btrim(observed.value #>> '{}');
      if length(observed_text) not between 1 and 240 then raise invalid_parameter_value; end if;
      if observed.key in ('act','class','title') then
        if lower(observed_text) is distinct from lower(brand.data->>observed.key) then raise invalid_parameter_value; end if;
        observed_text:=brand.data->>observed.key;
      end if;
      if observed.key='observations' and upper(observed_text) in ('OTRO','EXTRAS','NO SE ENCONTRARON REGISTROS')
      then raise invalid_parameter_value; end if;
      if observed.key in ('filed','published','oppositionStart','oppositionEnd','granted','expires') then
        if (observed.value #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise invalid_parameter_value; end if;
        perform (observed.value #>> '{}')::date;
      end if;
      checked:=checked || jsonb_build_object(observed.key,observed_text);
      select coalesce(r.observed->observed.key,r.changes->observed.key->'after') into prior_value
      from public.cvstudio_brand_inpi_reviews r
      where r.outcome in ('changed','unchanged')
        and (r.observed ? observed.key or r.changes ? observed.key)
      order by r.completed_at desc, r.id desc limit 1;
      if not found then prior_value:=brand.data->observed.key; end if;
      if prior_value is distinct from checked->observed.key then
        delta:=delta || jsonb_build_object(observed.key,jsonb_build_object('before',prior_value,'after',checked->observed.key));
      end if;
    end loop;
    if (brand.data || checked)->>'oppositionEnd' < (brand.data || checked)->>'oppositionStart'
      or (brand.data || checked)->>'expires' < (brand.data || checked)->>'granted'
    then raise invalid_parameter_value; end if;
    result_name:=case when delta='{}'::jsonb then 'unchanged' else 'changed' end;
    if (brand.data || checked) is distinct from brand.data then
      update public.cvstudio_brand_records
      set data=data || checked
        || case when checked ? 'status' then jsonb_build_object('source',current_review.source) else '{}'::jsonb end
      where id=brand.id;
    end if;
  else
    result_name:=outcome_name;
  end if;
  completed:=clock_timestamp();
  review_day:=to_char(completed at time zone 'America/Argentina/Buenos_Aires','YYYY-MM-DD');
  if result_name='changed' then
    title_suffix:=to_char(completed at time zone 'America/Argentina/Buenos_Aires','YYYY-MM-DD HH24:MI:SS.US');
    insert into public.cvstudio_brand_records(kind,data) values
      ('movement',jsonb_build_object('title','Cambios registrados en la consulta asistida','date',review_day,'type','Otro movimiento',
         'source',current_review.source,'notes','Ver detalle de cambios en la bitácora del INPI.')),
      ('alert',jsonb_build_object('title','Cambios en el expediente INPI · ' || title_suffix,'status','Pendiente',
         'risk','Medio','notes','Consultá la bitácora del expediente para revisar los campos modificados.'));
  end if;
  update public.cvstudio_brand_inpi_reviews
  set completed_at=completed,outcome=result_name,changes=delta,observed=checked,error_type=case when result_name='error' then error_name end
  where id=review_id;
  return jsonb_build_object('id',review_id,'outcome',result_name);
end
$inpi$;
commit;
