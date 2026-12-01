begin;

alter table public.fit_questionnaires add column reviewed_at timestamptz;

create table public.fit_assigned_questionnaires (
  id uuid primary key,
  student_id uuid not null references public.fit_students(id),
  kind text not null check (kind in ('initial','followup','custom')),
  title text not null check (length(btrim(title)) between 1 and 120),
  prompts jsonb not null check (jsonb_typeof(prompts)='array' and jsonb_array_length(prompts) between 1 and 16),
  assigned_at timestamptz not null default now(),
  answers jsonb,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  check ((answers is null)=(submitted_at is null)),
  check (answers is null or jsonb_typeof(answers)='array'),
  check (reviewed_at is null or (submitted_at is not null and reviewed_at>=submitted_at))
);
create index fit_assigned_questionnaires_student on public.fit_assigned_questionnaires(student_id,assigned_at desc);
alter table public.fit_assigned_questionnaires enable row level security;
revoke all on public.fit_assigned_questionnaires from public,anon,authenticated;
grant select on public.fit_assigned_questionnaires to authenticated;
create policy fit_assigned_questionnaire_read on public.fit_assigned_questionnaires
for select to authenticated
using ((select fit_private.staff_access(false)) and exists (
  select 1 from public.fit_students s where s.id=fit_assigned_questionnaires.student_id and
  (s.coach_id=(select auth.uid()) or (s.user_id=(select auth.uid()) and s.status in ('active','paused')))
));

create function fit_private.assign_questionnaire(p_id uuid,p_student uuid,p_kind text,p_title text,p_prompts jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  recipient uuid;
  clean_prompts jsonb;
  assigned uuid;
  clean_title text := btrim(p_title);
begin
  if actor is null or not fit_private.staff_access(true) then
    raise exception 'Tu acceso no permite asignar cuestionarios.' using errcode='42501';
  end if;
  select s.user_id into recipient from public.fit_students s where s.id=p_student
    and s.coach_id=actor and s.status in ('active','paused') for share;
  if recipient is null then raise exception 'El expediente necesita un portal vinculado y disponible.' using errcode='42501'; end if;
  if p_id is null or p_kind is null or p_kind not in ('initial','followup','custom') or clean_title is null
    or char_length(clean_title) not between 1 and 120 or jsonb_typeof(p_prompts) is distinct from 'array'
    or octet_length(p_prompts::text)>20000 then
    raise exception 'Revisá el título y las preguntas del cuestionario.' using errcode='22023';
  end if;
  if jsonb_array_length(p_prompts) not between 1 and 16 or exists(
    select 1 from jsonb_array_elements(p_prompts) as p(value)
    where jsonb_typeof(value->'label') is distinct from 'string'
      or char_length(btrim(value->>'label')) not between 1 and 240
      or jsonb_typeof(value->'required') is distinct from 'boolean'
  ) then raise exception 'Agregá entre 1 y 16 preguntas válidas.' using errcode='22023'; end if;
  select jsonb_agg(jsonb_build_object('label',btrim(p.value->>'label'),'required',p.value->'required') order by p.pos)
    into clean_prompts from jsonb_array_elements(p_prompts) with ordinality as p(value,pos);
  insert into public.fit_assigned_questionnaires(id,student_id,kind,title,prompts)
    values(p_id,p_student,p_kind,clean_title,clean_prompts)
    on conflict(id) do nothing returning id into assigned;
  if assigned is null then
    if exists(select 1 from public.fit_assigned_questionnaires q where q.id=p_id and q.student_id=p_student
      and q.title=clean_title and q.kind=p_kind and q.prompts=clean_prompts) then return p_id; end if;
    raise exception 'Volvé a abrir el formulario para asignar el cuestionario.' using errcode='23505';
  end if;
  insert into public.fit_notifications(recipient,student_id,message)
    values(recipient,p_student,'Nuevo cuestionario asignado: '||clean_title);
  return assigned;
end;
$$;

create function fit_private.submit_questionnaire(p_id uuid,p_answers jsonb,p_consent boolean) returns void
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  assignment public.fit_assigned_questionnaires;
  trainer uuid;
  normalized jsonb;
begin
  if actor is null or not fit_private.staff_access(true) then
    raise exception 'Tu acceso no permite enviar respuestas.' using errcode='42501';
  end if;
  select q.* into assignment
    from public.fit_assigned_questionnaires q join public.fit_students s on s.id=q.student_id
    where q.id=p_id and s.user_id=actor and s.status in ('active','paused') for update of q for share of s;
  if not found then raise exception 'El cuestionario no está disponible.' using errcode='42501'; end if;
  if assignment.submitted_at is not null then return; end if;
  select s.coach_id into trainer from public.fit_students s where s.id=assignment.student_id;
  if p_consent is distinct from true or jsonb_typeof(p_answers) is distinct from 'array' or octet_length(p_answers::text)>100000 then
    raise exception 'Revisá las respuestas y confirmá que querés compartirlas con tu entrenador.' using errcode='22023';
  end if;
  if jsonb_array_length(p_answers)<>jsonb_array_length(assignment.prompts) or exists(
    select 1 from jsonb_array_elements(p_answers) with ordinality as a(value,pos)
    where jsonb_typeof(a.value) is distinct from 'string'
      or char_length(a.value#>>'{}')>1400
      or ((assignment.prompts->(a.pos::int-1)->>'required')::boolean and btrim(a.value#>>'{}')='')
  ) or not exists(select 1 from jsonb_array_elements_text(p_answers) as a(value) where btrim(a.value)<>'') then
    raise exception 'Completá las preguntas obligatorias y escribí al menos una respuesta.' using errcode='22023';
  end if;
  select jsonb_agg(btrim(a.value) order by a.pos) into normalized
    from jsonb_array_elements_text(p_answers) with ordinality as a(value,pos);
  update public.fit_assigned_questionnaires set answers=normalized,submitted_at=clock_timestamp() where id=p_id;
  insert into public.fit_notifications(recipient,student_id,message)
    values(trainer,assignment.student_id,'Un alumno completó el cuestionario: '||assignment.title);
end;
$$;

create function fit_private.review_questionnaire(p_id uuid,p_initial boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not fit_private.staff_access(true) then
    raise exception 'Tu acceso no permite revisar cuestionarios.' using errcode='42501';
  end if;
  if p_initial is true then
    update public.fit_questionnaires q set reviewed_at=coalesce(q.reviewed_at,clock_timestamp())
      from public.fit_students s where q.id=p_id and s.id=q.student_id and s.coach_id=auth.uid();
  else
    update public.fit_assigned_questionnaires q set reviewed_at=coalesce(q.reviewed_at,clock_timestamp())
      from public.fit_students s where q.id=p_id and s.id=q.student_id and s.coach_id=auth.uid()
        and q.submitted_at is not null;
  end if;
  if not found then
    raise exception 'El cuestionario no está disponible para revisar.' using errcode='42501';
  end if;
end;
$$;

create function public.fit_assign_questionnaire(p_id uuid,p_student uuid,p_kind text,p_title text,p_prompts jsonb) returns uuid
language sql security invoker set search_path='' as $$ select fit_private.assign_questionnaire(p_id,p_student,p_kind,p_title,p_prompts); $$;
create function public.fit_submit_questionnaire(p_id uuid,p_answers jsonb,p_consent boolean) returns void
language sql security invoker set search_path='' as $$ select fit_private.submit_questionnaire(p_id,p_answers,p_consent); $$;
create function public.fit_review_questionnaire(p_id uuid,p_initial boolean) returns void
language sql security invoker set search_path='' as $$ select fit_private.review_questionnaire(p_id,p_initial); $$;

revoke execute on function
  fit_private.assign_questionnaire(uuid,uuid,text,text,jsonb),fit_private.submit_questionnaire(uuid,jsonb,boolean),fit_private.review_questionnaire(uuid,boolean),
  public.fit_assign_questionnaire(uuid,uuid,text,text,jsonb),public.fit_submit_questionnaire(uuid,jsonb,boolean),public.fit_review_questionnaire(uuid,boolean)
  from public,anon;
grant execute on function
  fit_private.assign_questionnaire(uuid,uuid,text,text,jsonb),fit_private.submit_questionnaire(uuid,jsonb,boolean),fit_private.review_questionnaire(uuid,boolean),
  public.fit_assign_questionnaire(uuid,uuid,text,text,jsonb),public.fit_submit_questionnaire(uuid,jsonb,boolean),public.fit_review_questionnaire(uuid,boolean)
  to authenticated;

commit;
