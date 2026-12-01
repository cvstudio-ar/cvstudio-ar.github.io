begin;

create table public.fit_commercial_offers (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.fit_coaches(user_id),
  name text not null check(length(btrim(name)) between 1 and 140),
  description text not null default '' check(length(description)<=1400),
  months integer not null check(months between 1 and 36),
  price numeric(14,2) not null check(price between 0 and 999999999999.99),
  services text[] not null default '{}' check(cardinality(services)<=16 and length(array_to_string(services,''))<=2200),
  visible boolean not null default true,
  available_from date,
  available_until date,
  promotion_percent numeric(5,2) not null default 0 check(promotion_percent between 0 and 100),
  promotion_from date,
  promotion_until date,
  created_at timestamptz not null default now(),
  check(available_from is null or available_until is null or available_from<=available_until),
  check(promotion_from is null or promotion_until is null or promotion_from<=promotion_until)
);
create index fit_commercial_offers_coach on public.fit_commercial_offers(coach_id,months,created_at);

create table public.fit_collection_settings (
  coach_id uuid primary key default auth.uid() references public.fit_coaches(user_id),
  alias text not null default '' check(length(alias)<=80),
  bank_number text not null default '' check(bank_number='' or bank_number ~ '^[0-9]{22}$'),
  account_holder text not null default '' check(length(account_holder)<=160),
  instructions text not null default '' check(length(instructions)<=2000),
  payment_url text not null default '' check(length(payment_url)<=400 and
    (payment_url='' or payment_url ~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?([/?#][^[:space:]]*)?$'))
);
alter table public.fit_commercial_offers enable row level security;
alter table public.fit_collection_settings enable row level security;
revoke all on public.fit_commercial_offers,public.fit_collection_settings from public,anon,authenticated;
grant select,insert on public.fit_commercial_offers,public.fit_collection_settings to authenticated;
grant update(name,description,months,price,services,visible,available_from,available_until,promotion_percent,promotion_from,promotion_until)
  on public.fit_commercial_offers to authenticated;
grant update(alias,bank_number,account_holder,instructions,payment_url) on public.fit_collection_settings to authenticated;
create policy fit_offers_read on public.fit_commercial_offers for select to authenticated
using (coach_id=(select auth.uid()) and (select fit_private.staff_access(false)));
create policy fit_offers_add on public.fit_commercial_offers for insert to authenticated
with check (coach_id=(select auth.uid()) and (select fit_private.staff_access(true)));
create policy fit_offers_edit on public.fit_commercial_offers for update to authenticated
using (coach_id=(select auth.uid()) and (select fit_private.staff_access(true)))
with check (coach_id=(select auth.uid()) and (select fit_private.staff_access(true)));
create policy fit_collection_read on public.fit_collection_settings for select to authenticated
using (coach_id=(select auth.uid()) and (select fit_private.staff_access(false)));
create policy fit_collection_add on public.fit_collection_settings for insert to authenticated
with check (coach_id=(select auth.uid()) and (select fit_private.staff_access(true)));
create policy fit_collection_edit on public.fit_collection_settings for update to authenticated
using (coach_id=(select auth.uid()) and (select fit_private.staff_access(true)))
with check (coach_id=(select auth.uid()) and (select fit_private.staff_access(true)));

alter table public.fit_payments add column offer_snapshot jsonb,
  add column starts_on date,
  add column cancelled_at timestamptz,
  add constraint fit_payment_commercial_state check (
    offer_snapshot is null or
      (jsonb_typeof(offer_snapshot)='object' and (paid_on is null)=(starts_on is null)
       and (starts_on is null or starts_on<due_on) and (cancelled_at is null or paid_on is null))
  );
-- Remove the old table-wide INSERT privilege before making quote fields server-owned.
revoke insert on public.fit_payments from authenticated;
grant insert(student_id,plan,term,amount,currency,paid_on,due_on,method,notes) on public.fit_payments to authenticated;
create policy fit_payment_legacy_edit on public.fit_payments as restrictive for update to authenticated
using (offer_snapshot is null) with check (offer_snapshot is null);

alter table fit_private.invitations add column commercial_quote jsonb;

create function fit_private.seed_commercial_offers(p_coach uuid) returns void
language sql set search_path='' as $$
  insert into public.fit_commercial_offers(coach_id,name,months,price,description,services)
  select p_coach,offer.name,offer.months,offer.price,'Entrenamiento y seguimiento personalizado.',
    array['Entrenamiento personalizado','Seguimiento diario','Planificación alimentaria orientativa','Control de progresos',
      'Asesoramiento en suplementación','Acompañamiento','Acceso a la plataforma privada']
  from (values ('Mensual',1,89900),('Trimestral',3,239900),('Semestral',6,380000)) offer(name,months,price)
$$;
select fit_private.seed_commercial_offers(user_id) from public.fit_coaches;

create function fit_private.seed_commercial_offers_trigger() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform fit_private.seed_commercial_offers(new.user_id);
  return new;
end $$;
create trigger fit_seed_commercial_offers after insert on public.fit_coaches
for each row execute function fit_private.seed_commercial_offers_trigger();

create function fit_private.commerce_today() returns date
language sql stable set search_path='' as $$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date
$$;
create function fit_private.offer_visible(p public.fit_commercial_offers) returns boolean
language sql stable set search_path='' as $$
  select p.visible and coalesce(p.available_from<=fit_private.commerce_today(),true)
    and coalesce(p.available_until>=fit_private.commerce_today(),true)
$$;
create function fit_private.offer_price(p public.fit_commercial_offers) returns numeric
language sql stable set search_path='' as $$
  select round(p.price*(1-(case when coalesce(p.promotion_from<=fit_private.commerce_today(),true)
    and coalesce(p.promotion_until>=fit_private.commerce_today(),true) then p.promotion_percent else 0 end)/100),2)
$$;
create function fit_private.quote_offer(p public.fit_commercial_offers,p_discount numeric) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('offer_id',p.id,'name',p.name,'months',p.months,'description',p.description,'services',p.services,
    'list_price',p.price,'offer_price',fit_private.offer_price(p),'individual_discount',p_discount,
    'total',round(fit_private.offer_price(p)-p_discount,2))
$$;
create function fit_private.commercial_invitation(p_token text) returns fit_private.invitations
language sql stable set search_path='' as $$
  select i from fit_private.invitations i join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null
  where p_token ~ '^[a-f0-9]{64}$' and i.secret_hash=extensions.digest(p_token,'sha256')
    and lower(u.email)=i.email and i.revoked_at is null and i.accepted_at is null
    and (i.expires_at>now() or i.received_at is not null)
    and (i.submission_user is null or i.submission_user=u.id)
$$;
create function fit_private.insert_commercial_payment(p_student uuid,p_quote jsonb) returns uuid
language sql set search_path='' as $$
  insert into public.fit_payments(student_id,plan,term,amount,due_on,offer_snapshot)
  values (p_student,p_quote->>'name',
    case (p_quote->>'months')::integer when 1 then 'monthly' when 3 then 'quarterly' when 6 then 'semiannual' else 'custom' end,
    (p_quote->>'total')::numeric, (fit_private.commerce_today()+make_interval(months=>(p_quote->>'months')::integer))::date,p_quote)
  returning id
$$;

create function fit_private.materialize_commercial_invitation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.accepted_at is null and new.accepted_at is not null and new.commercial_quote is not null then
    perform fit_private.insert_commercial_payment(new.student_id,new.commercial_quote);
    new.commercial_quote:=null;
  end if;
  return new;
end $$;
create trigger fit_materialize_commercial_invitation before update of accepted_at on fit_private.invitations
for each row execute function fit_private.materialize_commercial_invitation();

create function fit_private.commerce_select(p_offer uuid,p_token text,p_student uuid,p_expected numeric,p_discount numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); dossier public.fit_students; invitation fit_private.invitations;
  offer public.fit_commercial_offers; provider uuid; quote jsonb; new_id uuid; coach_request boolean:=p_student is not null;
begin
  if actor is null or not fit_private.staff_access(coach_request) then
    raise exception 'Acceso no disponible.' using errcode='42501';
  end if;
  if coach_request then
    select * into dossier from public.fit_students where id=p_student and coach_id=actor and status<>'archived' for update;
    provider:=dossier.coach_id;
  elsif p_token is not null then
    select (fit_private.commercial_invitation(p_token)).id into new_id;
    select * into invitation from fit_private.invitations where id=new_id and accepted_at is null and revoked_at is null for update;
    provider:=invitation.coach_id;
    if invitation.commercial_quote is not null then
      raise exception 'Ya tenés una solicitud pendiente. Revisá los datos de pago.';
    end if;
  else
    select * into dossier from public.fit_students where user_id=actor and status in ('active','evaluation','paused') for update;
    provider:=dossier.coach_id;
  end if;
  if provider is null then raise exception 'El expediente o la invitación ya no están disponibles.' using errcode='42501'; end if;
  select * into offer from public.fit_commercial_offers where id=p_offer and coach_id=provider for share;
  if not found or (not coach_request and not fit_private.offer_visible(offer)) then
    raise exception 'El plan ya no está disponible. Volvé a abrir la sección.' using errcode='22023';
  end if;
  if not coach_request and (p_expected is null or p_expected<>fit_private.offer_price(offer)) then
    raise exception 'El precio cambió. Volvé a abrir la sección para revisar el importe.' using errcode='22023';
  end if;
  p_discount:=case when coach_request then coalesce(p_discount,0) else 0 end;
  if not (p_discount between 0 and fit_private.offer_price(offer)) then
    raise exception 'El descuento individual debe estar entre cero y el importe del plan.' using errcode='22023';
  end if;
  quote:=fit_private.quote_offer(offer,p_discount);
  if invitation.id is not null then
    update fit_private.invitations set commercial_quote=quote where id=invitation.id;
    insert into public.fit_notifications(recipient,student_id,message) values
      (provider,invitation.student_id,'Solicitud de plan '||offer.name||' durante la incorporación de '||invitation.email||'.');
    return invitation.id;
  end if;
  if exists(select 1 from public.fit_payments where student_id=dossier.id and offer_snapshot is not null
    and paid_on is null and cancelled_at is null) then
    raise exception 'Ya hay una solicitud pendiente en este expediente. Confirmala o cancelala antes de crear otra.';
  end if;
  new_id:=fit_private.insert_commercial_payment(dossier.id,quote);
  if not coach_request then
    insert into public.fit_notifications(recipient,student_id,message) values
      (provider,dossier.id,'Nueva solicitud de contratación: '||offer.name||'.');
  elsif dossier.user_id is not null then
    insert into public.fit_notifications(recipient,student_id,message) values
      (dossier.user_id,dossier.id,'Tu entrenador preparó el plan '||offer.name||'. Consultá el importe en Planes y contratación.');
  end if;
  return new_id;
end $$;

create function fit_private.commerce_manage(p_id uuid,p_action text,p_paid date,p_due date,p_method text,p_notes text)
returns void language plpgsql security definer set search_path='' as $$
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
      from public.fit_payments p where p.student_id=dossier.id and p.paid_on is not null and p.id<>payment.id;
    beginning:=greatest(p_paid,coverage);
    expiry:=coalesce(p_due,(beginning+make_interval(months=>(payment.offer_snapshot->>'months')::integer))::date);
  else
    beginning:=payment.starts_on;
    expiry:=coalesce(p_due,payment.due_on);
  end if;
  if expiry<=beginning then raise exception 'El vencimiento debe ser posterior al inicio del período.' using errcode='22023'; end if;
  if exists(select 1 from public.fit_payments p where p.student_id=dossier.id and p.id<>p_id
      and p.starts_on>beginning and expiry>p.starts_on) then
    raise exception 'El vencimiento se superpone con otro período ya confirmado.' using errcode='22023';
  end if;
  update public.fit_payments set paid_on=p_paid,starts_on=beginning,due_on=expiry,method=coalesce(p_method,''),notes=coalesce(p_notes,'')
    where id=p_id;
  if dossier.user_id is not null and (p_action='confirm' or expiry<>payment.due_on) then
    insert into public.fit_notifications(recipient,student_id,message) values(dossier.user_id,dossier.id,
      (case when p_action='confirm' then 'Pago confirmado para ' else 'Nuevo vencimiento para ' end)||payment.plan||
      '. Período del '||to_char(beginning,'DD/MM/YYYY')||' al '||to_char(expiry,'DD/MM/YYYY')||' (fecha de vencimiento).');
  end if;
end $$;
create function fit_private.commercial_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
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
      from public.fit_payments p where p.student_id=dossier.id and p.paid_on is not null and p.starts_on>today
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
end $$;

-- Existing clients continue to receive the previous membership shape.
create or replace function fit_private.membership() returns jsonb
language sql stable security definer set search_path='' as $$
  select case when jsonb_typeof(c)='object' then c-'starts_on'-'commercial' end
  from (select fit_private.commercial_view(null)->'current' c) x
$$;
create or replace function fit_private.invite_inbox() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'email',i.email,'phone',i.phone,'expires_at',i.expires_at,'received_at',i.received_at,'answers',i.answers,
    'student_id',s.id,'student_name',s.name,'commercial_quote',i.commercial_quote,
    'state',case when i.accepted_at is not null then 'accepted' when i.received_at is not null then 'received'
      when i.revoked_at is not null then 'revoked' when i.expires_at<=now() then 'expired'
      when i.shared_at is not null then 'sent' else 'created' end
  ) order by i.created_at desc),'[]'::jsonb)
  from fit_private.invitations i
  left join public.fit_students s on s.coach_id=i.coach_id and
    ((i.student_id is not null and s.id=i.student_id) or (i.student_id is null and s.email=i.email))
  where i.coach_id=(select auth.uid()) and fit_private.staff_access(false)
$$;

create function public.fit_commercial_view(p_token text default null) returns jsonb
language sql stable security invoker set search_path='' as $$ select fit_private.commercial_view(p_token) $$;
create function public.fit_commerce_select(p_offer uuid,p_token text,p_student uuid,p_expected numeric,p_discount numeric) returns uuid
language sql security invoker set search_path='' as $$
  select fit_private.commerce_select(p_offer,p_token,p_student,p_expected,p_discount)
$$;
create function public.fit_commerce_manage(p_id uuid,p_action text,p_paid date,p_due date,p_method text,p_notes text) returns void
language sql security invoker set search_path='' as $$
  select fit_private.commerce_manage(p_id,p_action,p_paid,p_due,p_method,p_notes)
$$;

revoke all on function fit_private.seed_commercial_offers(uuid),fit_private.seed_commercial_offers_trigger(),
  fit_private.commerce_today(),fit_private.offer_visible(public.fit_commercial_offers),
  fit_private.offer_price(public.fit_commercial_offers),fit_private.quote_offer(public.fit_commercial_offers,numeric),
  fit_private.commercial_invitation(text),fit_private.insert_commercial_payment(uuid,jsonb),
  fit_private.materialize_commercial_invitation() from public,anon,authenticated;
revoke all on function fit_private.commercial_view(text),fit_private.commerce_select(uuid,text,uuid,numeric,numeric),
  fit_private.commerce_manage(uuid,text,date,date,text,text),
  public.fit_commercial_view(text),public.fit_commerce_select(uuid,text,uuid,numeric,numeric),
  public.fit_commerce_manage(uuid,text,date,date,text,text) from public,anon;
grant execute on function fit_private.commercial_view(text),fit_private.commerce_select(uuid,text,uuid,numeric,numeric),
  fit_private.commerce_manage(uuid,text,date,date,text,text),
  public.fit_commercial_view(text),public.fit_commerce_select(uuid,text,uuid,numeric,numeric),
  public.fit_commerce_manage(uuid,text,date,date,text,text) to authenticated;

commit;
