alter table public.fit_payments drop constraint fit_payment_commercial_state;
alter table public.fit_payments add constraint fit_payment_commercial_state check (
  offer_snapshot is null or (jsonb_typeof(offer_snapshot)='object'
    and (paid_on is null)=(starts_on is null) and (starts_on is null or starts_on<due_on))
);

create table fit_private.payment_audit (
  payment_id uuid not null references public.fit_payments(id),
  actor uuid,
  changed_at timestamptz not null default clock_timestamp(),
  action text not null check(action in ('edited','voided')),
  previous jsonb not null,
  current_state jsonb not null
);
create index fit_payment_audit_lookup on fit_private.payment_audit(payment_id,changed_at desc);
alter table fit_private.payment_audit enable row level security;
revoke all on fit_private.payment_audit from public,anon,authenticated;

create function fit_private.record_payment_edit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old is distinct from new then
    insert into fit_private.payment_audit(payment_id,actor,action,previous,current_state)
    values(old.id,auth.uid(),case when old.cancelled_at is null and new.cancelled_at is not null then 'voided' else 'edited' end,
      to_jsonb(old),to_jsonb(new));
  end if;
  return new;
end $$;
revoke all on function fit_private.record_payment_edit() from public,anon,authenticated;
create trigger fit_audit_payment_edit after update on public.fit_payments
for each row execute function fit_private.record_payment_edit();

alter policy fit_payment_legacy_edit on public.fit_payments
using (offer_snapshot is null and cancelled_at is null)
with check (offer_snapshot is null and cancelled_at is null);

create function fit_private.void_payment(p_id uuid,p_paid boolean) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); pupil public.fit_students; payment public.fit_payments;
begin
  if actor is null or not fit_private.staff_access(true) then
    raise exception 'Acceso de entrenador requerido.' using errcode='42501';
  end if;
  select s.* into pupil from public.fit_students s join public.fit_payments p on p.student_id=s.id
  where p.id=p_id and s.coach_id=actor and s.status<>'archived' for update of s;
  if not found then raise exception 'Pago no disponible.' using errcode='42501'; end if;
  select * into payment from public.fit_payments where id=p_id and student_id=pupil.id for update;
  if not found or payment.cancelled_at is not null or (payment.paid_on is not null) is distinct from p_paid then
    raise exception 'El pago cambió. Actualizá el expediente antes de continuar.';
  end if;
  update public.fit_payments set cancelled_at=clock_timestamp() where id=payment.id;
  if pupil.user_id is not null then
    insert into public.fit_notifications(recipient,student_id,message) values(pupil.user_id,pupil.id,
      case when p_paid then 'Tu entrenador corrigió un registro de pago. Revisá el estado de tu plan.'
      else 'Tu entrenador retiró un registro pendiente. Revisá el estado de tu plan.' end);
  end if;
end $$;

create function public.fit_void_payment(p_id uuid,p_paid boolean) returns void
language sql security invoker set search_path='' as $$ select fit_private.void_payment(p_id,p_paid) $$;

CREATE OR REPLACE FUNCTION fit_private.commerce_manage(p_id uuid, p_action text, p_paid date, p_due date, p_method text, p_notes text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); today date:=fit_private.commerce_today();
  payment public.fit_payments; dossier public.fit_students; coverage date; beginning date; expiry date;
begin
  if actor is null or p_action is null or p_action not in ('confirm','edit','cancel') or not fit_private.staff_access(true) then
    raise exception 'Acceso no disponible.' using errcode='42501';
  end if;
  select s.* into dossier from public.fit_students s join public.fit_payments p on p.student_id=s.id
    where p.id=p_id and (s.coach_id=actor or (p_action='cancel' and s.user_id=actor)) and s.status<>'archived' for update of s;
  if not found then raise exception 'La contratación no está disponible.' using errcode='42501'; end if;
  select * into payment from public.fit_payments where id=p_id and student_id=dossier.id and offer_snapshot is not null for update;
  if not found or payment.cancelled_at is not null then raise exception 'La solicitud ya no está disponible.'; end if;
  if p_action='cancel' then
    if payment.paid_on is not null then raise exception 'Un período pagado conserva su registro.'; end if;
    update public.fit_payments set cancelled_at=now() where id=p_id;
    if actor=dossier.user_id then
      insert into public.fit_notifications(recipient,student_id,message)
        values(dossier.coach_id,dossier.id,'El alumno canceló su solicitud de plan '||payment.plan||'.');
    elsif dossier.user_id is not null then
      insert into public.fit_notifications(recipient,student_id,message)
        values(dossier.user_id,dossier.id,'Tu entrenador canceló la solicitud del plan '||payment.plan||'.');
    end if;
    return;
  end if;
  if (p_action='confirm' and payment.paid_on is not null) or (p_action='edit' and payment.paid_on is null) then
    raise exception 'Actualizá la sección antes de volver a guardar este pago.';
  end if;
  if p_paid is null or p_paid>today then raise exception 'Indicá una fecha de pago válida, hasta hoy.' using errcode='22023'; end if;
  if p_action='confirm' then
    select max(p.due_on+case when p.offer_snapshot is null then 1 else 0 end) into coverage
      from public.fit_payments p where p.student_id=dossier.id and p.paid_on is not null and p.cancelled_at is null and p.id<>payment.id;
    beginning:=greatest(p_paid,coverage);
    expiry:=coalesce(p_due,(beginning+make_interval(months=>(payment.offer_snapshot->>'months')::integer))::date);
  else
    beginning:=payment.starts_on;
    expiry:=coalesce(p_due,payment.due_on);
  end if;
  if expiry<=beginning then raise exception 'El vencimiento debe ser posterior al inicio del período.' using errcode='22023'; end if;
  if exists(select 1 from public.fit_payments p where p.student_id=dossier.id and p.id<>p_id
      and p.cancelled_at is null and p.starts_on>beginning and expiry>p.starts_on) then
    raise exception 'El vencimiento se superpone con otro período ya confirmado.' using errcode='22023';
  end if;
  update public.fit_payments set paid_on=p_paid,starts_on=beginning,due_on=expiry,method=coalesce(p_method,''),notes=coalesce(p_notes,'')
    where id=p_id;
  if dossier.user_id is not null and (p_action='confirm' or expiry<>payment.due_on) then
    insert into public.fit_notifications(recipient,student_id,message) values(dossier.user_id,dossier.id,
      (case when p_action='confirm' then 'Pago confirmado para ' else 'Nuevo vencimiento para ' end)||payment.plan||
      '. Período del '||to_char(beginning,'DD/MM/YYYY')||' al '||to_char(expiry,'DD/MM/YYYY')||' (fecha de vencimiento).');
  end if;
end $function$;

create function fit_private.correct_commercial_payment(p_id uuid,p_action text,p_paid date,p_due date,p_method text,p_notes text,p_amount numeric)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_action not in ('confirm','edit') or p_action is null or p_amount is null
    or not (p_amount between 0 and 999999999999.99) then
    raise exception 'Revisá el importe del pago.' using errcode='22023';
  end if;
  perform fit_private.commerce_manage(p_id,p_action,p_paid,p_due,p_method,p_notes);
  update public.fit_payments set amount=p_amount where id=p_id and amount<>p_amount;
end $$;

create function public.fit_correct_commercial_payment(p_id uuid,p_action text,p_paid date,p_due date,p_method text,p_notes text,p_amount numeric)
returns void language sql security invoker set search_path='' as $$
  select fit_private.correct_commercial_payment(p_id,p_action,p_paid,p_due,p_method,p_notes,p_amount)
$$;

-- Preserve cancelled payment details but never use them to activate a renewal.
CREATE OR REPLACE FUNCTION fit_private.commercial_view(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare provider uuid; dossier public.fit_students; invitation fit_private.invitations; current_plan jsonb; next_plan jsonb;
  pending jsonb; offers jsonb; bank jsonb; today date:=fit_private.commerce_today();
begin
  if auth.uid() is null or not fit_private.staff_access(false) then return null; end if;
  if p_token is not null then
    invitation:=fit_private.commercial_invitation(p_token);
    provider:=invitation.coach_id;
    if invitation.commercial_quote is not null then
      pending:=jsonb_build_array(jsonb_build_object('plan',invitation.commercial_quote->>'name',
        'amount',invitation.commercial_quote->'total','offer_snapshot',invitation.commercial_quote));
    end if;
  else
    select * into dossier from public.fit_students where user_id=auth.uid() and status in ('active','evaluation','paused');
    provider:=dossier.coach_id;
    if provider is not null then
      select jsonb_build_object('plan',p.plan,'term',p.term,'due_on',p.due_on,'paid',p.paid_on is not null,
        'starts_on',p.starts_on,'commercial',p.offer_snapshot is not null) into current_plan
      from public.fit_payments p where p.student_id=dossier.id and p.cancelled_at is null
        and (p.starts_on is null or p.starts_on<=today) and (p.offer_snapshot is null or p.paid_on is not null)
      order by (p.paid_on is not null) desc,p.due_on desc,p.created_at desc limit 1;
      select jsonb_build_object('plan',p.plan,'due_on',p.due_on,'starts_on',p.starts_on) into next_plan
      from public.fit_payments p where p.student_id=dossier.id and p.paid_on is not null and p.cancelled_at is null and p.starts_on>today
      order by p.starts_on,p.id limit 1;
      select jsonb_agg(jsonb_build_object('id',p.id,'plan',p.plan,'amount',p.amount,'offer_snapshot',p.offer_snapshot)
        order by p.created_at desc) into pending from public.fit_payments p
      where p.student_id=dossier.id and p.cancelled_at is null and p.paid_on is null and p.offer_snapshot is not null;
    end if;
  end if;
  if provider is null then return null; end if;
  select jsonb_agg(fit_private.quote_offer(o,0) order by o.months,o.created_at,o.id) into offers
    from public.fit_commercial_offers o where o.coach_id=provider and fit_private.offer_visible(o);
  if pending is not null then
    select to_jsonb(c)-'coach_id' into bank from public.fit_collection_settings c where c.coach_id=provider;
  end if;
  return jsonb_build_object('offers',coalesce(offers,'[]'::jsonb),'pending',coalesce(pending,'[]'::jsonb),
    'payment',bank,'current',current_plan,'next',next_plan);
end $function$;

revoke all on function fit_private.void_payment(uuid,boolean),public.fit_void_payment(uuid,boolean),
  fit_private.correct_commercial_payment(uuid,text,date,date,text,text,numeric),
  public.fit_correct_commercial_payment(uuid,text,date,date,text,text,numeric) from public,anon,authenticated;
grant execute on function fit_private.void_payment(uuid,boolean),public.fit_void_payment(uuid,boolean),
  fit_private.correct_commercial_payment(uuid,text,date,date,text,text,numeric),
  public.fit_correct_commercial_payment(uuid,text,date,date,text,text,numeric) to authenticated;

create or replace function public.fit_schedule(p_student uuid,p_title text,p_kind text,p_when timestamp,
  p_pattern text,p_count integer,p_reminder boolean,p_notes text) returns integer
language plpgsql security invoker set search_path='' as $$
declare series uuid:=gen_random_uuid(); count_ integer; inserted integer;
begin
  if p_when is null or p_pattern is null or p_pattern not in ('once','weekly','fortnightly','monthly')
    or p_count is null or p_count not between 1 and 24 then raise exception 'Recurrencia inválida'; end if;
  count_:=case when p_pattern='once' then 1 else p_count end;
  perform pg_advisory_xact_lock(hashtextextended('fit/schedule/'||p_student::text,0));
  insert into public.fit_events(student_id,series_id,title,kind,scheduled_at,reminder,notes)
    select p_student,series,trim(p_title),p_kind,slot.scheduled_at,coalesce(p_reminder,false),coalesce(p_notes,'')
    from generate_series(0,count_-1) as number
    cross join lateral (
      select (p_when+case p_pattern
        when 'weekly' then make_interval(days=>number*7)
        when 'fortnightly' then make_interval(days=>number*14)
        when 'monthly' then make_interval(months=>number)
        else interval '0' end) at time zone 'America/Argentina/Buenos_Aires' as scheduled_at
    ) slot
    where not exists(select 1 from public.fit_events e where e.student_id=p_student
      and e.kind=p_kind and lower(trim(e.title))=lower(trim(p_title))
      and e.scheduled_at=slot.scheduled_at and e.status<>'cancelled');
  get diagnostics inserted=row_count;
  return inserted;
end $$;

CREATE OR REPLACE FUNCTION fit_private.schedule_many(p_students uuid[], p_title text, p_kind text, p_when timestamp without time zone, p_pattern text, p_count integer, p_reminder boolean, p_notes text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); sid uuid; recipient uuid; total integer:=0; inserted integer;
begin
  if actor is null or not fit_private.staff_access(true) or p_students is null
    or cardinality(p_students) not between 1 and 50 then
    raise exception 'Elegí entre uno y 50 expedientes que puedas gestionar.' using errcode='42501';
  end if;
  for sid in select distinct unnest(p_students) order by 1 loop
    select s.user_id into recipient from public.fit_students s where s.id=sid and s.coach_id=actor
      and s.status<>'archived' for share;
    if not found then raise exception 'Uno de los expedientes no está disponible.' using errcode='42501'; end if;
    inserted:=public.fit_schedule(sid,p_title,p_kind,p_when,p_pattern,p_count,p_reminder,p_notes);
    total:=total+inserted;
    if inserted>0 and p_reminder and recipient is not null then
      insert into public.fit_notifications(recipient,student_id,message)
      values(recipient,sid,'Nueva actividad en tu calendario: '||btrim(p_title));
    end if;
  end loop;
  return total;
end;
$function$;

CREATE OR REPLACE FUNCTION fit_private.change_event(p_id uuid, p_action text, p_title text, p_kind text, p_when timestamp without time zone, p_reminder boolean, p_notes text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    perform pg_advisory_xact_lock(hashtextextended('fit/schedule/'||row_data.student_id::text,0));
    if exists(select 1 from public.fit_events e where e.id<>p_id and e.student_id=row_data.student_id
      and e.kind=p_kind and lower(trim(e.title))=lower(trim(p_title))
      and e.scheduled_at=next_time and e.status<>'cancelled') then
      raise exception 'Ya existe una actividad equivalente en ese horario.' using errcode='23505';
    end if;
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
$function$;
