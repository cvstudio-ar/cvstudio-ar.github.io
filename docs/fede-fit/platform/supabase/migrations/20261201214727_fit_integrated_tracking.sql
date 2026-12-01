begin;

alter table public.fit_students add column goal text not null default '' check(length(goal)<=2000);
grant update (goal) on public.fit_students to authenticated;

alter table public.fit_events add column rescheduled_at timestamptz;
alter table public.fit_events drop constraint fit_events_kind_check,
  add constraint fit_events_kind_check check(kind in ('training','checkin','measurement','plan','nutrition','supplements','questionnaire','photo','other'));

alter table public.fit_checkins
  add column event_id uuid unique references public.fit_events(id),
  add column reviewed_at timestamptz,
  add column shared_feedback text not null default '' check(length(shared_feedback)<=2000),
  add column measurements jsonb not null default '{}' check(jsonb_typeof(measurements)='object'),
  add column photo_positions text[] not null default '{}',
  add column photo_consent_at timestamptz,
  add constraint fit_checkin_photo_consent check (
    photo_positions <@ array['frente','dorso','costado','perfil'] and cardinality(photo_positions)<=4
    and (cardinality(photo_positions)=0)=(photo_consent_at is null)
  );
alter table public.fit_checkins drop constraint fit_checkins_check,
  add constraint fit_checkin_content check(weight is not null or waist is not null or adherence is not null or
    length(btrim(notes))>0 or measurements<>'{}'::jsonb or cardinality(photo_positions)>0);
revoke insert on public.fit_checkins from authenticated;
grant insert (student_id,author_id,recorded_on,weight,waist,adherence,notes) on public.fit_checkins to authenticated;

create table public.fit_checkin_private (
  checkin_id uuid primary key references public.fit_checkins(id),
  note text not null check(length(note)<=2000)
);
alter table public.fit_checkin_private enable row level security;
revoke all on public.fit_checkin_private from public,anon,authenticated;
grant select on public.fit_checkin_private to authenticated;
create policy fit_checkin_private_read on public.fit_checkin_private for select to authenticated
using ((select fit_private.staff_access(false)) and exists (
  select 1 from public.fit_checkins c join public.fit_students s on s.id=c.student_id
  where c.id=checkin_id and s.coach_id=(select auth.uid())
));

create table public.fit_payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.fit_students(id),
  plan text not null check(length(btrim(plan)) between 1 and 140),
  term text not null check(term in ('monthly','quarterly','semiannual','custom')),
  amount numeric(14,2) not null check(amount between 0 and 999999999999.99),
  currency text not null default 'ARS' check(currency ~ '^[A-Z]{3}$'),
  paid_on date,
  due_on date not null,
  method text not null default '' check(length(method)<=80),
  notes text not null default '' check(length(notes)<=2000),
  created_at timestamptz not null default now()
);
create index fit_payments_student_due on public.fit_payments(student_id,due_on desc);
alter table public.fit_payments enable row level security;
revoke all on public.fit_payments from public,anon,authenticated;
grant select,insert on public.fit_payments to authenticated;
grant update (plan,term,amount,currency,paid_on,due_on,method,notes) on public.fit_payments to authenticated;
create policy fit_payments_read on public.fit_payments for select to authenticated
using ((select fit_private.staff_access(false)) and exists (
  select 1 from public.fit_students s where s.id=student_id and s.coach_id=(select auth.uid())
));
create policy fit_payments_add on public.fit_payments for insert to authenticated
with check ((select fit_private.staff_access(true)) and exists (
  select 1 from public.fit_students s where s.id=student_id and s.coach_id=(select auth.uid())
));
create policy fit_payments_edit on public.fit_payments for update to authenticated
using ((select fit_private.staff_access(true)) and exists (
  select 1 from public.fit_students s where s.id=student_id and s.coach_id=(select auth.uid())
))
with check ((select fit_private.staff_access(true)) and exists (
  select 1 from public.fit_students s where s.id=student_id and s.coach_id=(select auth.uid())
));

create function fit_private.membership() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('plan',p.plan,'term',p.term,'due_on',p.due_on,'paid',p.paid_on is not null)
  from public.fit_payments p join public.fit_students s on s.id=p.student_id
  where s.user_id=auth.uid() and s.status in ('active','paused') and fit_private.staff_access(false)
  order by p.due_on desc,p.created_at desc limit 1
$$;

create function fit_private.schedule_many(p_students uuid[],p_title text,p_kind text,p_when timestamp,p_pattern text,
  p_count integer,p_reminder boolean,p_notes text) returns integer
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); sid uuid; recipient uuid; total integer:=0;
begin
  if actor is null or not fit_private.staff_access(true) or p_students is null
    or cardinality(p_students) not between 1 and 50 then
    raise exception 'Elegí entre uno y 50 expedientes que puedas gestionar.' using errcode='42501';
  end if;
  for sid in select distinct unnest(p_students) loop
    select s.user_id into recipient from public.fit_students s where s.id=sid and s.coach_id=actor
      and s.status<>'archived' for share;
    if not found then raise exception 'Uno de los expedientes no está disponible.' using errcode='42501'; end if;
    total:=total+public.fit_schedule(sid,p_title,p_kind,p_when,p_pattern,p_count,p_reminder,p_notes);
    if p_reminder and recipient is not null then
      insert into public.fit_notifications(recipient,student_id,message)
      values(recipient,sid,'Nueva actividad en tu calendario: '||btrim(p_title));
    end if;
  end loop;
  return total;
end;
$$;

create function fit_private.change_event(p_id uuid,p_action text,p_title text,p_kind text,p_when timestamp,
  p_reminder boolean,p_notes text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); row_data public.fit_events; next_time timestamptz; recipient uuid; notice text;
begin
  if actor is null or not fit_private.staff_access(true) then
    raise exception 'Tu acceso no permite modificar actividades.' using errcode='42501';
  end if;
  select e.* into row_data from public.fit_events e join public.fit_students s on s.id=e.student_id
    where e.id=p_id and s.coach_id=actor and s.status<>'archived' for update of e;
  if not found or row_data.status<>'pending' then raise exception 'La actividad ya no está pendiente.' using errcode='42501'; end if;
  if p_action='edit' then
    if p_when is null then raise exception 'Indicá la nueva fecha de la actividad.' using errcode='22023'; end if;
    next_time:=p_when at time zone 'America/Argentina/Buenos_Aires';
    update public.fit_events set title=btrim(p_title),kind=p_kind,scheduled_at=next_time,reminder=coalesce(p_reminder,false),
      notes=coalesce(p_notes,''),rescheduled_at=case when next_time<>row_data.scheduled_at then clock_timestamp() else row_data.rescheduled_at end where id=p_id;
    if next_time<>row_data.scheduled_at then notice:='Se reprogramó una actividad: '||btrim(p_title); end if;
  elsif p_action='cancel' then
    update public.fit_events set status='cancelled' where id=p_id;
    notice:='Se retiró una actividad del calendario: '||row_data.title;
  elsif p_action='done' then
    if row_data.kind in ('checkin','measurement','photo') then
      raise exception 'El control pasa a recibido al registrar la evolución.' using errcode='22023';
    end if;
    update public.fit_events set status='done' where id=p_id;
  else raise exception 'Acción inválida.' using errcode='22023';
  end if;
  if notice is not null then
    select s.user_id into recipient from public.fit_students s where s.id=row_data.student_id;
    if recipient is not null then
      insert into public.fit_notifications(recipient,student_id,message) values(recipient,row_data.student_id,notice);
    end if;
  end if;
end;
$$;

create function fit_private.can_send_control(p_student uuid,p_actor uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(
    select 1 from public.fit_students s where s.id=p_student and s.user_id=p_actor and s.status='active'
      and (s.allow_checkins or exists(select 1 from public.fit_events e where e.student_id=s.id and e.status='pending'
        and e.kind in ('checkin','measurement','photo')))
  )
$$;

create function fit_private.save_control(
  p_id uuid,p_student uuid,p_event uuid,p_date date,p_weight numeric,p_waist numeric,p_adherence smallint,p_notes text,
  p_measurements jsonb,p_positions text[],p_consent boolean
) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  student public.fit_students;
  activity public.fit_events;
  existing public.fit_checkins;
  positions text[]:=coalesce(p_positions,'{}');
  measures jsonb:=coalesce(p_measurements,'{}');
  coach boolean;
begin
  if actor is null or p_id is null or not fit_private.staff_access(true) then
    raise exception 'Tu acceso no permite guardar controles.' using errcode='42501';
  end if;
  select s.* into student from public.fit_students s where s.id=p_student
    and s.status<>'archived' and (s.coach_id=actor or (s.user_id=actor and s.status='active')) for share;
  if not found then raise exception 'El expediente no está disponible.' using errcode='42501'; end if;
  coach:=student.coach_id=actor;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
  if p_date is null or p_date>(now() at time zone 'America/Argentina/Buenos_Aires')::date
    or jsonb_typeof(measures)<>'object' or octet_length(measures::text)>1200 then
    raise exception 'Revisá la fecha y las mediciones del control.' using errcode='22023';
  end if;
  if exists (
    select 1 from jsonb_each(measures) as m(key,value)
    where key not in ('hip','chest','arm','thigh') or jsonb_typeof(value)<>'number'
    or case when jsonb_typeof(value)='number' then (value#>>'{}')::numeric not between 1 and 350 else true end
  ) then raise exception 'Las medidas corporales deben estar entre 1 y 350 cm.' using errcode='22023'; end if;
  select c.* into existing from public.fit_checkins c where c.id=p_id for update;
  if found then
    if existing.student_id<>p_student or (not coach and existing.author_id<>actor) then
      raise exception 'El control no está disponible.' using errcode='42501';
    end if;
    if not coach then return p_id; end if;
    update public.fit_checkins set recorded_on=p_date,weight=p_weight,waist=p_waist,adherence=p_adherence,
      notes=coalesce(p_notes,''),measurements=measures where id=p_id;
    return p_id;
  end if;
  if p_event is not null then
    select e.* into activity from public.fit_events e where e.id=p_event and e.student_id=p_student
      and e.kind in ('checkin','measurement','photo') for update;
    if not found or activity.status<>'pending' then raise exception 'El control programado ya no está pendiente.' using errcode='42501'; end if;
  elsif not coach and not student.allow_checkins then
    raise exception 'Elegí un control programado para enviar tus datos.' using errcode='42501';
  end if;
  if cardinality(positions)>0 then
    if coach or p_consent is distinct from true or not (positions <@ array['frente','dorso','costado','perfil'])
      or cardinality(positions)<>(select count(distinct label) from unnest(positions) label)
      or exists(select 1 from unnest(positions) label where not exists (
        select 1 from storage.objects o where o.bucket_id='fede-fit-progress' and o.owner_id=actor::text
          and o.name=p_student::text||'/'||p_id::text||'/'||label||'.jpg'
      )) then raise exception 'Revisá el consentimiento y los archivos de este control.' using errcode='22023'; end if;
  end if;
  insert into public.fit_checkins(id,student_id,author_id,event_id,recorded_on,weight,waist,adherence,notes,
      measurements,photo_positions,photo_consent_at)
    values(p_id,p_student,actor,p_event,p_date,p_weight,p_waist,p_adherence,coalesce(p_notes,''),measures,positions,
      case when cardinality(positions)>0 then clock_timestamp() end);
  if p_event is not null then update public.fit_events set status='done' where id=p_event; end if;
  return p_id;
end;
$$;

create function fit_private.review_control(p_id uuid,p_shared text,p_private text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); dossier uuid; recipient uuid; previously_reviewed timestamptz;
begin
  if actor is null or not fit_private.staff_access(true) then
    raise exception 'Tu acceso no permite revisar controles.' using errcode='42501';
  end if;
  select c.student_id,s.user_id,c.reviewed_at into dossier,recipient,previously_reviewed
    from public.fit_checkins c join public.fit_students s on s.id=c.student_id
    where c.id=p_id and s.coach_id=actor for update of c;
  if not found then raise exception 'El control no está disponible.' using errcode='42501'; end if;
  update public.fit_checkins set reviewed_at=coalesce(reviewed_at,clock_timestamp()),shared_feedback=coalesce(p_shared,'') where id=p_id;
  insert into public.fit_checkin_private(checkin_id,note) values(p_id,coalesce(p_private,''))
    on conflict(checkin_id) do update set note=excluded.note;
  if recipient is not null and previously_reviewed is null then
    insert into public.fit_notifications(recipient,student_id,message) values(recipient,dossier,'Tu entrenador revisó un control.');
  end if;
end;
$$;

-- The original one-level objects keep their existing policies.
alter policy fit_photo_read on storage.objects using (bucket_id='fede-fit-progress'
  and array_length(storage.foldername(objects.name),1)=1 and exists(
    select 1 from public.fit_students s where s.id::text=(storage.foldername(objects.name))[1] and s.photo_consent
  ));
alter policy fit_photo_delete on storage.objects using (bucket_id='fede-fit-progress'
  and array_length(storage.foldername(objects.name),1)=1 and exists(
    select 1 from public.fit_students s where s.id::text=(storage.foldername(objects.name))[1] and
      (s.coach_id=(select auth.uid()) or (s.user_id=(select auth.uid()) and objects.owner_id=(select auth.uid())::text))
  ));

create function fit_private.control_photo_access(p_name text,p_owner text,p_mode text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare a text[]; sid uuid; rid uuid; label text; actor uuid:=auth.uid(); student public.fit_students;
begin
  if actor is null or p_name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/(frente|dorso|costado|perfil)\.jpg$' then return false; end if;
  a:=string_to_array(p_name,'/');
  sid:=a[1]::uuid; rid:=a[2]::uuid; label:=split_part(a[3],'.',1);
  select s.* into student from public.fit_students s where s.id=sid;
  if not found then return false; end if;
  if p_mode='read' then
    if (student.coach_id=actor or (student.user_id=actor and student.status in ('active','paused'))) and exists(
      select 1 from public.fit_checkins c where c.id=rid and c.student_id=sid
        and c.photo_consent_at is not null and label=any(c.photo_positions)
    ) then return true; end if;
    return student.user_id=actor and student.status='active' and p_owner=actor::text;
  end if;
  if student.user_id is distinct from actor or student.status<>'active' or (p_mode='delete' and p_owner is distinct from actor::text)
    or exists(select 1 from public.fit_checkins c where c.id=rid) then return false; end if;
  return p_mode='delete' or (p_mode='insert' and fit_private.can_send_control(sid,actor));
exception when invalid_text_representation then return false;
end;
$$;

create policy fit_control_photo_read on storage.objects for select to authenticated
using(bucket_id='fede-fit-progress' and fit_private.control_photo_access(name,owner_id,'read'));
create policy fit_control_photo_upload on storage.objects for insert to authenticated
with check(bucket_id='fede-fit-progress' and fit_private.control_photo_access(name,owner_id,'insert'));
create policy fit_control_photo_delete on storage.objects for delete to authenticated
using(bucket_id='fede-fit-progress' and fit_private.control_photo_access(name,owner_id,'delete'));

create function public.fit_my_membership() returns jsonb language sql security invoker set search_path=''
as $$ select fit_private.membership(); $$;
create function public.fit_schedule_many(p_students uuid[],p_title text,p_kind text,p_when timestamp,p_pattern text,
  p_count integer,p_reminder boolean,p_notes text) returns integer language sql security invoker set search_path=''
as $$ select fit_private.schedule_many(p_students,p_title,p_kind,p_when,p_pattern,p_count,p_reminder,p_notes); $$;
create function public.fit_change_event(p_id uuid,p_action text,p_title text,p_kind text,p_when timestamp,p_reminder boolean,p_notes text)
returns void language sql security invoker set search_path=''
as $$ select fit_private.change_event(p_id,p_action,p_title,p_kind,p_when,p_reminder,p_notes); $$;
create function public.fit_save_control(p_id uuid,p_student uuid,p_event uuid,p_date date,p_weight numeric,p_waist numeric,
  p_adherence smallint,p_notes text,p_measurements jsonb,p_positions text[],p_consent boolean) returns uuid
language sql security invoker set search_path=''
as $$ select fit_private.save_control(p_id,p_student,p_event,p_date,p_weight,p_waist,p_adherence,p_notes,p_measurements,p_positions,p_consent); $$;
create function public.fit_review_control(p_id uuid,p_shared text,p_private text) returns void language sql security invoker set search_path=''
as $$ select fit_private.review_control(p_id,p_shared,p_private); $$;

revoke execute on function fit_private.can_send_control(uuid,uuid) from public,anon,authenticated;
revoke execute on function
  fit_private.membership(),fit_private.schedule_many(uuid[],text,text,timestamp,text,integer,boolean,text),
  fit_private.change_event(uuid,text,text,text,timestamp,boolean,text),
  fit_private.save_control(uuid,uuid,uuid,date,numeric,numeric,smallint,text,jsonb,text[],boolean),
  fit_private.review_control(uuid,text,text),fit_private.control_photo_access(text,text,text),
  public.fit_my_membership(),public.fit_schedule_many(uuid[],text,text,timestamp,text,integer,boolean,text),
  public.fit_change_event(uuid,text,text,text,timestamp,boolean,text),
  public.fit_save_control(uuid,uuid,uuid,date,numeric,numeric,smallint,text,jsonb,text[],boolean),
  public.fit_review_control(uuid,text,text)
  from public,anon;
grant execute on function
  fit_private.membership(),fit_private.schedule_many(uuid[],text,text,timestamp,text,integer,boolean,text),
  fit_private.change_event(uuid,text,text,text,timestamp,boolean,text),
  fit_private.save_control(uuid,uuid,uuid,date,numeric,numeric,smallint,text,jsonb,text[],boolean),
  fit_private.review_control(uuid,text,text),fit_private.control_photo_access(text,text,text),
  public.fit_my_membership(),public.fit_schedule_many(uuid[],text,text,timestamp,text,integer,boolean,text),
  public.fit_change_event(uuid,text,text,text,timestamp,boolean,text),
  public.fit_save_control(uuid,uuid,uuid,date,numeric,numeric,smallint,text,jsonb,text[],boolean),
  public.fit_review_control(uuid,text,text)
  to authenticated;
commit;
