alter table public.fit_checkins alter column recorded_on set default (now() at time zone 'America/Argentina/Buenos_Aires')::date;

alter policy fit_checkin_create on public.fit_checkins with check(
  author_id=(select auth.uid()) and recorded_on<=(now() at time zone 'America/Argentina/Buenos_Aires')::date and exists(
    select 1 from public.fit_students s where s.id=fit_checkins.student_id and (
      (s.coach_id=(select auth.uid()) and s.status<>'archived') or
      (s.user_id=(select auth.uid()) and s.status='active' and s.allow_checkins)
    )
  )
);

CREATE OR REPLACE FUNCTION fit_private.import_student(p_legacy text, p_name text, p_email text, p_phone text, p_model text, p_data jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); address text:=lower(trim(p_email)); result uuid; item jsonb; target_kind text;
begin
  if not fit_private.staff_access(true) then raise exception 'Tu acceso no permite modificar este espacio.' using errcode='42501'; end if;
  if actor is null or not exists(select 1 from public.fit_coaches where user_id=actor)
    then raise exception 'Acceso de entrenador requerido' using errcode='42501'; end if;
  if address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or length(trim(coalesce(p_legacy,''))) not between 1 and 100 or octet_length(p_data::text)>1000000
    then raise exception 'Perfil local o correo inválido'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||'/'||address,0));
  select id into result from public.fit_students where coach_id=actor and legacy_id=p_legacy;
  if found then return result; end if;
  insert into public.fit_students(coach_id,name,email,phone,model,legacy_id)
    values(actor,trim(p_name),address,left(coalesce(p_phone,''),32),p_model,p_legacy)
    on conflict (coach_id,email) do nothing returning id into result;
  if not found then raise exception 'El correo ya tiene un expediente. Verificá la correspondencia antes de importar.'; end if;
  if jsonb_typeof(p_data->'questionnaire')='object' then
    insert into public.fit_questionnaires(student_id,answers,consent_version)
      values(result,p_data->'questionnaire','legacy-local');
  end if;
  if length(trim(coalesce(p_data->>'notes','')))>0 then
    insert into public.fit_notes(student_id,body) values(result,left(trim(p_data->>'notes'),4000));
  end if;
  for item in select value from jsonb_array_elements(coalesce(p_data->'plans','[]'::jsonb)) loop
    target_kind:=item->>'kind';
    perform fit_private.save_plan(null,0,result,target_kind,left(coalesce(item->>'title','Plan importado'),140),
      (now() at time zone 'America/Argentina/Buenos_Aires')::date,null,'draft',item->'payload');
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_data->'events','[]'::jsonb)) loop
    insert into public.fit_events(student_id,title,kind,scheduled_at,status,notes)
      values(result,left(item->>'title',140),item->>'kind',(item->>'when')::timestamp at time zone 'America/Argentina/Buenos_Aires',item->>'status',left(coalesce(item->>'notes',''),2000));
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_data->'checkins','[]'::jsonb)) loop
    insert into public.fit_checkins(student_id,author_id,recorded_on,weight,waist,adherence,notes)
      values(result,actor,(item->>'date')::date,(item->>'weight')::numeric,(item->>'waist')::numeric,
        (item->>'adherence')::smallint,left(coalesce(item->>'notes',''),2000));
  end loop;
  return result;
end $function$;
