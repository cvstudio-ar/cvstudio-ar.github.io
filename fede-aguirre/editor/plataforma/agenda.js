import {dateKey,db,esc,run,when} from './api.js';
import {newest} from './plans.js?v=estabilidad1';

export const eventTypes={training:'Entrenamiento',checkin:'Control',measurement:'Mediciones',questionnaire:'Cuestionario',
  plan:'Actualización de plan',nutrition:'Alimentación',supplements:'Suplementación',photo:'Seguimiento fotográfico',
  other:'Otra actividad',expiry:'Vencimiento de planificación',membership:'Vencimiento comercial',renewal:'Renovación'};
export const controlKinds=['checkin','measurement','photo'];
const modes={day:'Día',week:'Semana',month:'Mes'};
const iso=date=>date.toISOString().slice(0,10);
const toDate=date=>new Date(date+'T12:00:00Z');
const add=(date,n)=>{const copy=new Date(date);copy.setUTCDate(copy.getUTCDate()+n);return copy;};
const dateTimeLocal=value=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires',
  dateStyle:'short',timeStyle:'short'}).format(new Date(value)).replace(' ','T');
const nextFriday=()=>{
  const today=toDate(dateKey());
  const candidate=iso(add(today,(5-today.getUTCDay()+7)%7));
  return Date.parse(candidate+'T09:00:00-03:00')<Date.now()?iso(add(toDate(candidate),7)):candidate;
};
const option=(value,label,current)=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>';
const btn=(label,action,id)=>'<button type="button" data-action="'+action+'" data-id="'+esc(id??'')+'">'+esc(label)+'</button>';
const calendarStatus={pending:'Pendiente',done:'Realizada',cancelled:'Retirada'};
export function activityStatus(row,check){
  return check?.reviewed_at?'Revisado':check?'Recibido':row.status==='pending'&&row.rescheduled_at?'Reprogramado':calendarStatus[row.status];
}
export function changePeriod(date,mode,steps){
  const pivot=toDate(date);
  if(mode==='month'){
    pivot.setUTCDate(1);
    pivot.setUTCMonth(pivot.getUTCMonth()+steps);
    return iso(pivot);
  }
  return iso(add(pivot,steps*(mode==='week'?7:1)));
}
function period(date,mode){
  const pivot=toDate(date);
  if(mode==='month'){
    const from=toDate(date.slice(0,7)+'-01');
    return [from,add(toDate(changePeriod(date,mode,1)),-1)];
  }
  if(mode==='day')return [pivot,pivot];
  const monday=add(pivot,-(pivot.getUTCDay()+6)%7);
  return [monday,add(monday,6)];
}
const daysBetween=(start,end)=>Array.from({length:Math.round((end-start)/86400000)+1},(_,i)=>iso(add(start,i)));
function additions(model,history=false){
  const at=(day)=>day+'T12:00:00-03:00';
  const virtual=(student_id,title,kind,scheduled_at,label,status='pending',dateOnly=false)=>({student_id,title,kind,scheduled_at,derived:true,label,status,dateOnly});
  const today=dateKey();
  const revisions=model.remotePlans.filter(row=>row.student_id&&['assigned','suspended'].includes(row.status));
  const latest=newest(revisions.filter(row=>row.starts_on<=today));
  const outlook=newest(revisions).filter(row=>row.starts_on>today);
  const publications=(history?revisions:[...new Set([...latest,...outlook])]);
  const deadlines=latest.concat(outlook).filter(row=>row.status==='assigned'&&row.ends_on>=today&&!outlook.some(next=>
    next.series_id===row.series_id&&next.revision>row.revision&&next.starts_on<=row.ends_on));
  const payments=model.payments.filter(p=>!p.cancelled_at&&(p.paid_on||!p.offer_snapshot));
  return [
    ...publications.map(row=>virtual(row.student_id,row.title,row.kind==='training'?'plan':row.kind,row.created_at,
      row.status==='suspended'?'Suspendida':'Publicada','done')),
    ...deadlines.map(row=>virtual(row.student_id,row.title,'expiry',at(row.ends_on),'Finaliza','pending',true)),
    ...model.assigned.filter(q=>history||!q.submitted_at).map(q=>virtual(q.student_id,q.title,'questionnaire',
      history&&q.submitted_at?q.submitted_at:q.assigned_at,q.reviewed_at?'Revisado':q.submitted_at?'Completado':'Pendiente',q.submitted_at?'done':'pending')),
    ...(history?model.initialQuestions.map(q=>virtual(q.student_id,'Cuestionario inicial del registro','questionnaire',
      q.received_at,q.reviewed_at?'Revisado':'Completado','done')):[]),
    ...payments.flatMap(p=>[
      ...(p.due_on>=today||history?[virtual(p.student_id,p.plan,'membership',at(p.due_on),p.paid_on?'Vence':'Pago pendiente','pending',true)]:[]),
      ...(p.paid_on?[virtual(p.student_id,p.plan,'renewal',at(p.paid_on),'Pago registrado','done',true)]:[])
    ]),
    ...model.controls.filter(c=>!c.event_id&&c.photo_positions?.length)
      .map(c=>virtual(c.student_id,'Registro de '+c.photo_positions.length+' fotos','photo',at(c.recorded_on),c.reviewed_at?'Revisado':'Recibido','done',true))
  ];
}
export function dossierActivity(model,studentId){
  return model.remoteEvents.filter(e=>e.status!=='cancelled').concat(additions(model,true))
    .filter(e=>e.student_id===studentId).sort((a,b)=>Date.parse(b.scheduled_at)-Date.parse(a.scheduled_at));
}
function eventForm(students,state,edit){
  const control=!edit&&state.create==='control';
  const eligible=students.filter(s=>s.status!=='archived');
  const firstDate=control?nextFriday()+'T09:00':state.date+'T09:00';
  return '<form data-form="'+(edit?'agenda-edit':'agenda-add')+'"'+(edit?' data-id="'+esc(edit.id)+'"':'')+'>'+
    (!edit?'<fieldset class="agenda-pupils"><legend>Alumnos</legend>'+eligible.map(s=>'<label><input type="checkbox" name="students" value="'+
      esc(s.id)+'"'+(state.student===s.id?' checked':'')+'> '+esc(s.name)+'</label>').join('')+'</fieldset>':'')+
    '<div class="grid"><label>Título<input name="title" required maxlength="140" value="'+esc(edit?.title||(control?'Control semanal':''))+'"></label>'+
    '<label>Tipo<select name="kind">'+Object.entries(eventTypes).filter(([key])=>!['expiry','membership','renewal'].includes(key)).map(([key,value])=>
      option(key,value,edit?.kind||(control?'checkin':'training'))).join('')+'</select></label>'+
    '<label>Fecha y hora (Buenos Aires)<input type="datetime-local" name="when" required value="'+esc(edit?dateTimeLocal(edit.scheduled_at):firstDate)+'"></label>'+
    (!edit?'<label>Frecuencia<select name="pattern">'+[['once','Una vez'],['weekly','Semanal'],['fortnightly','Quincenal'],['monthly','Mensual']].map(([k,v])=>
      option(k,v,control?'weekly':'once')).join('')+'</select></label><label>Cantidad de fechas si se repite<input type="number" name="count" min="1" max="24" value="'+
      (control?12:1)+'" required></label>':'')+
    '</div><label class="tracking-check"><input type="checkbox" name="reminder" '+((edit?.reminder??control)?'checked':'')+
    '> Recordatorio interno</label><label>Observaciones para el alumno<textarea name="notes" maxlength="2000">'+esc(edit?.notes)+'</textarea></label>'+
    '<div class="actions"><button class="primary" type="submit">'+(edit?'Guardar cambios':'Agendar')+'</button>'+
    btn('Cerrar','agenda-close')+'</div></form>';
}
export function coachAgenda(model,state){
  const [from,to]=period(state.date,state.mode);
  const min=iso(from),max=iso(to);
  const pupils=new Map(model.students.map(s=>[s.id,s]));
  const checks=new Map(model.controls.filter(c=>c.event_id).map(c=>[c.event_id,c]));
  const edit=model.remoteEvents.find(e=>e.id===state.edit&&e.status==='pending');
  const events=model.remoteEvents.concat(additions(model))
    .filter(e=>(!state.student||e.student_id===state.student)&&(!state.kind||e.kind===state.kind)&&
      (state.status?e.status===state.status:e.status!=='cancelled'))
    .map(event=>({...event,date:dateKey(new Date(event.scheduled_at))}));
  const dayFormat=new Intl.DateTimeFormat('es-AR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
  const periodFormat=new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeZone:'UTC'});
  const grouped=new Map();
  for(const e of events.filter(e=>e.date>=min&&e.date<=max).sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at))){
    if(!grouped.has(e.date))grouped.set(e.date,[]);
    grouped.get(e.date).push(e);
  }
  const chooser='<div class="grid agenda-filters"><label>Alumno<select id="agendaStudent">'+option('','Todos los alumnos',state.student)+
    model.students.map(s=>option(s.id,s.name,state.student)).join('')+'</select></label>'+
    '<label>Tipo de actividad<select id="agendaKind">'+option('','Todas las actividades',state.kind)+
    Object.entries(eventTypes).map(([key,value])=>option(key,value,state.kind)).join('')+'</select></label>'+
    '<label>Estado<select id="agendaStatus">'+option('','Todos los estados vigentes',state.status)+
    Object.entries(calendarStatus).map(([key,value])=>option(key,value,state.status)).join('')+'</select></label></div>';
  const nav='<div class="actions agenda-modes" aria-label="Vista del calendario">'+Object.entries(modes).map(([key,value])=>
    '<button type="button" data-action="agenda-mode-overview" data-id="'+key+'" aria-pressed="'+(key===state.mode)+'">'+value+'</button>').join('')+
    btn('Hoy','agenda-today')+'</div><div class="fit-cal-head">'+btn('Anterior','agenda-period','-1')+
    '<h3>'+esc(state.mode==='month'?new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric',timeZone:'UTC'}).format(from):
      state.mode==='day'?periodFormat.format(from):periodFormat.formatRange(from,to))+'</h3>'+btn('Siguiente','agenda-period','1')+'</div>';
  const month=state.mode==='month'?'<div class="agenda-month">'+['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(day=>'<span>'+day+'</span>').join('')+
    '<span></span>'.repeat((from.getUTCDay()+6)%7)+daysBetween(from,to).map(day=>{
      const rows=grouped.get(day)||[];
      return '<button type="button" data-action="agenda-day-overview" data-id="'+day+'" aria-label="'+esc(dayFormat.format(toDate(day)))+'">'+
        Number(day.slice(-2))+(rows.length?'<small>'+rows.length+' actividades</small>':'')+'</button>';
    }).join('')+'</div>':'';
  const card=e=>{
    const student=pupils.get(e.student_id);
    const check=checks.get(e.id);
    return '<article class="agenda-activity" data-kind="'+esc(e.kind)+'"><div><strong>'+esc(e.title)+'</strong>'+
      '<p>'+esc([student?.name,eventTypes[e.kind],e.derived?e.label:activityStatus(e,check)].filter(Boolean).join(' · '))+'</p>'+
      '<p class="muted">'+esc(e.dateOnly?periodFormat.format(toDate(e.date)):when(e.scheduled_at))+(e.reminder?' · Recordatorio interno':'')+'</p>'+
      (e.notes?'<p>'+esc(e.notes)+'</p>':'')+'</div><div class="actions">'+
      btn('Abrir expediente','student',e.student_id)+
      (check?btn('Ver control','control-open',check.id):'')+
      (!e.derived&&e.status==='pending'?btn('Editar o reprogramar','agenda-edit-open',e.id)+
        (controlKinds.includes(e.kind)?'':btn('Marcar realizada','agenda-done',e.id))+btn('Eliminar actividad','agenda-remove',e.id):'')+'</div></article>';
  };
  const list=[...grouped.entries()].map(([day,rows])=>'<section class="agenda-day-list"><h3>'+esc(dayFormat.format(toDate(day)))+'</h3>'+
    rows.map(card).join('')+'</section>').join('');
  const missing=events.filter(e=>!e.derived&&!checks.has(e.id)&&e.status==='pending'&&controlKinds.includes(e.kind)&&Date.parse(e.scheduled_at)<Date.now());
  const questionnaires=events.filter(e=>e.kind==='questionnaire'&&(e.label==='Pendiente'||e.status==='pending')).sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at));
  return chooser+nav+'<div class="actions agenda-create">'+btn('Nueva actividad','agenda-create','event')+
    btn('Programar controles semanales','agenda-create','control')+'</div>'+
    (edit||state.create?eventForm(model.students,state,edit):'')+
    '<details class="agenda-overdue"><summary>Controles sin recibir ('+missing.length+')</summary>'+
    (missing.map(card).join('')||'<p class="muted">No hay controles atrasados en este filtro.</p>')+'</details>'+
    '<details class="agenda-overdue"><summary>Cuestionarios pendientes ('+questionnaires.length+')</summary>'+
    (questionnaires.map(card).join('')||'<p class="muted">No hay cuestionarios pendientes en este filtro.</p>')+'</details>'+
    month+(list||'<p class="muted">No hay actividades para este período.</p>');
}
export function writeEvent(form){
  const values=Object.fromEntries(new FormData(form));
  const fields={p_title:values.title,p_kind:values.kind,p_when:values.when,p_reminder:values.reminder==='on',p_notes:values.notes};
  if(form.dataset.id)return run(db.rpc('fit_change_event',{p_id:form.dataset.id,p_action:'edit',...fields}));
  const students=new FormData(form).getAll('students');
  if(!students.length)throw new Error('Seleccioná al menos un alumno.');
  return run(db.rpc('fit_schedule_many',{...fields,p_students:students,p_pattern:values.pattern,p_count:Number(values.count)}));
}
export function changeEvent(id,action){
  return run(db.rpc('fit_change_event',{p_id:id,p_action:action,p_title:null,p_kind:null,p_when:null,p_reminder:null,p_notes:null}));
}
