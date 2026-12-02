import {dateKey,db,esc,run,when} from './api.js';
import {controlKinds} from './agenda.js?v=estabilidad1';
import {money,paymentStatus} from './billing.js?v=estabilidad1';
import {commercialPending,dueSoon} from './commerce.js?v=estabilidad1';
import {config} from './config.js?v=privado1';

export async function trackingRows(table,columns,filter=query=>query){
  const all=[];
  const key=table==='fit_checkin_private'?'checkin_id':'id';
  for(let offset=0;;offset+=350){
    const page=await run(filter(db.from(table).select(columns)).order(key).range(offset,offset+349));
    all.push(...page);
    if(page.length<350)return all;
  }
}
export function upcomingPlans(rows){
  const end=new Date(Date.now()+7*86400000);
  const today=dateKey(), cutoff=dateKey(end), series=new Map();
  for(const row of rows)if(row.student_id&&row.starts_on<=today&&row.status!=='draft'&&
    (!series.has(row.series_id)||series.get(row.series_id).revision<row.revision))series.set(row.series_id,row);
  return [...series.values()].filter(row=>row.status==='assigned'&&row.ends_on>=today&&row.ends_on<=cutoff)
    .sort((a,b)=>a.ends_on.localeCompare(b.ends_on));
}
export function overview(model){
  const today=dateKey(),month=today.slice(0,7),end=Date.now()+7*86400000;
  const names=new Map(model.students.map(s=>[s.id,s.name]));
  const item=(id,text,section='summary')=>'<article><strong>'+esc(names.get(id)||'')+'</strong><p>'+esc(text)+
    '</p><button type="button" data-action="student" data-dossier="'+section+'" data-id="'+esc(id)+'">Abrir expediente</button></article>';
  const metric=(icon,label,value,items)=>'<details class="tracking-metric"><summary>'+ (window.fitIcon?.(icon)||'')+'<strong>'+esc(value)+'</strong><span>'+label+
    '</span></summary>'+(items.join('')||'<p class="muted">Sin registros para mostrar.</p>')+'</details>';
  const active=model.students.filter(s=>s.status==='active');
  const checks=model.remoteEvents.filter(e=>e.status==='pending'&&controlKinds.includes(e.kind)&&Date.parse(e.scheduled_at)<=end)
    .sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at));
  const questionnaires=model.assigned.filter(q=>q.submitted_at&&!q.reviewed_at)
    .concat(model.initialQuestions.filter(q=>!q.reviewed_at).map(q=>({...q,title:'Cuestionario inicial del registro',submitted_at:q.received_at})))
    .sort((a,b)=>Date.parse(b.submitted_at)-Date.parse(a.submitted_at));
  const plans=upcomingPlans(model.remotePlans);
  const payments=model.payments.filter(p=>!p.cancelled_at);
  const pending=payments.filter(p=>p.offer_snapshot?commercialPending(p):!p.paid_on);
  const expiry=payments.filter(p=>(!p.starts_on||p.starts_on<=today)&&dueSoon({...p,paid:!!p.paid_on,commercial:!!p.offer_snapshot},today));
  const income=payments.filter(p=>p.paid_on?.startsWith(month));
  const totals=new Map();
  for(const row of income)totals.set(row.currency,(totals.get(row.currency)||0)+Math.round(Number(row.amount)*100));
  const labels=[...totals].map(([currency,cents])=>money(cents/100,currency));
  const intake=model.inbox.filter(q=>q.state==='received');
  const messages=model.conversations.filter(row=>Number(row.unread)>0);
  const unread=messages.reduce((total,row)=>total+Number(row.unread),0);
  const onboarding=model.students.filter(student=>!student.user_id&&student.status!=='archived'&&student.status!=='paused');
  const displayDate=new Intl.DateTimeFormat('es-AR',{dateStyle:'full',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date());
  const button=(name,action,id='',icon=action)=>'<button type="button" data-action="'+action+'" data-id="'+id+'">'+(window.fitIcon?.(icon)||'')+name+'</button>';
  const weekStart=new Date(today+'T12:00:00Z');
  weekStart.setUTCDate(weekStart.getUTCDate()-(weekStart.getUTCDay()+6)%7);
  const weekHeading=new Intl.DateTimeFormat('es-AR',{weekday:'short',day:'numeric',timeZone:'UTC'});
  const nearExpiry=payments.filter(row=>row.due_on&&(row.paid_on||!row.offer_snapshot));
  const calendar=Array.from({length:7},(_,index)=>{
    const day=new Date(weekStart);day.setUTCDate(day.getUTCDate()+index);
    const key=day.toISOString().slice(0,10);
    const rows=model.remoteEvents.filter(row=>row.status!=='cancelled'&&dateKey(new Date(row.scheduled_at))===key)
      .map(row=>[row.student_id,row.title,'activities']);
    for(const row of nearExpiry.filter(row=>row.due_on===key))rows.push([row.student_id,'Vence '+row.plan,'payments']);
    return '<div class="dashboard-day"'+(key===today?' aria-current="date"':'')+'><strong>'+esc(weekHeading.format(day))+'</strong>'+
      (rows.length?rows.map(([id,text,section])=>'<button type="button" data-action="student" data-id="'+esc(id)+'" data-dossier="'+section+'">'+
        esc(text+' · '+(names.get(id)||''))+'</button>').join(''):'<span class="muted">Sin actividad</span>')+'</div>';
  }).join('');
  const recent=model.students.map(row=>[row.created_at,row.id,'Nuevo expediente','summary'])
    .concat(questionnaires.map(row=>[row.submitted_at,row.student_id,row.title,'questionnaires']),
      income.map(row=>[row.paid_on+'T12:00:00-03:00',row.student_id,'Pago registrado','payments']),
      model.controls.map(row=>[row.recorded_on+'T12:00:00-03:00',row.student_id,'Control recibido','progress']),
      model.conversations.map(row=>[row.last_message_at,row.student_id,'Actividad en mensajería','messages']),
      model.remotePlans.filter(row=>row.student_id&&row.status==='assigned').map(row=>[row.created_at,row.student_id,row.title,row.kind]))
    .sort((a,b)=>Date.parse(b[0])-Date.parse(a[0])).slice(0,7);
  return '<header class="dashboard-header"><div><h3>Hola, '+esc(model.coachName||'')+'</h3><p>'+esc(displayDate)+'</p></div>'+
    '<div class="actions">'+button(config.webPush?'Activar notificaciones':'Notificaciones','nav','notifications','notifications')+
    button('Mensajería','nav','messages','messages')+
    '</div></header><div class="actions dashboard-actions">'+
    button('Agregar alumno','add-student','','add')+button('Crear entrenamiento','new-plan','training','training')+
    button('Crear alimentación','new-plan','nutrition','nutrition')+button('Registrar pago','quick-payment')+
    button('Programar control','quick-control','','calendar')+button('Abrir mensajería','nav','messages','messages')+
    '</div><div class="tracking-metrics dashboard-metrics">'+
    metric('students','Alumnos activos',active.length,active.map(r=>item(r.id,'Alumno activo')))+
    metric('calendar','Controles pendientes',checks.length,checks.map(e=>item(e.student_id,
      (Date.parse(e.scheduled_at)<Date.now()?'Sin recibir · ':'')+e.title+' · '+when(e.scheduled_at),'progress')))+
    metric('inbox','Cuestionarios sin revisar',questionnaires.length+intake.length,
      questionnaires.map(q=>item(q.student_id,q.title+' · '+when(q.submitted_at),'questionnaires')).concat(intake.length?
        ['<p>'+intake.length+' solicitudes por admitir.</p><button type="button" data-action="nav" data-id="inbox">Abrir solicitudes</button>']:[]))+
    metric('templates','Planes próximos a vencer',plans.length,plans.map(p=>item(p.student_id,p.title+' · '+p.ends_on,p.kind)))+
    metric('calendar','Contrataciones próximas a vencer',expiry.length,expiry.map(p=>item(p.student_id,p.plan+' · '+p.due_on,'payments')))+
    metric('notifications','Pagos pendientes o vencidos',pending.length,pending.map(p=>item(p.student_id,p.plan+' · '+
      (p.offer_snapshot?'Pendiente de pago':paymentStatus(p)+' · '+p.due_on),'payments')))+
    metric('save','Ingresos del mes',labels.join(' / ')||'0',income.map(p=>item(p.student_id,p.plan+' · '+money(p.amount,p.currency)+' · '+p.paid_on,'payments')))+
    metric('messages','Mensajes sin leer',unread,messages.map(row=>item(row.student_id,row.unread+' sin leer','messages')))+
    metric('students','Incorporaciones pendientes',onboarding.length,onboarding.map(row=>item(row.id,'Activar o consultar su acceso')))+
    '</div><div class="dashboard-columns"><section><h3>Requiere tu atención</h3>'+
    ([...questionnaires.slice(0,3).map(row=>item(row.student_id,row.title,'questionnaires')),
      ...checks.slice(0,3).map(row=>item(row.student_id,row.title+' · '+when(row.scheduled_at),'progress')),
      ...messages.slice(0,3).map(row=>item(row.student_id,row.unread+' mensajes pendientes','messages')),
      ...pending.filter(row=>!row.offer_snapshot&&row.due_on<today).slice(0,3).map(row=>item(row.student_id,row.plan+' · Pago vencido','payments')),
      ...expiry.slice(0,3).map(row=>item(row.student_id,row.plan+' · Próximo vencimiento','payments'))].join('')||'<p class="muted">Sin pendientes de revisión.</p>')+
    '</section><section><h3>Actividad reciente</h3>'+
    (recent.map(([date,id,title,section])=>item(id,title+' · '+when(date),section)).join('')||'<p class="muted">Sin actividad registrada.</p>')+
    '</section></div><section class="dashboard-week"><h3>Esta semana</h3><div>'+calendar+'</div></section>';
}
