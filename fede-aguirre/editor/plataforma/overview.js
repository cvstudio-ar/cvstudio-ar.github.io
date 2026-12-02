import {dateKey,db,esc,run,when} from './api.js';
import {controlKinds} from './agenda.js?v=estabilidad1';
import {money,paymentStatus} from './billing.js?v=estabilidad1';
import {commercialPending,dueSoon} from './commerce.js?v=estabilidad1';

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
  const item=(id,text)=>'<article><strong>'+esc(names.get(id)||'')+'</strong><p>'+esc(text)+
    '</p><button type="button" data-action="student" data-id="'+esc(id)+'">Abrir expediente</button></article>';
  const metric=(label,value,items)=>'<details class="tracking-metric"><summary><strong>'+esc(value)+'</strong><span>'+label+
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
  return '<div class="tracking-metrics dashboard-metrics">'+
    metric('Alumnos activos',active.length,active.map(r=>item(r.id,'Alumno activo')))+
    metric('Controles pendientes hasta los próximos 7 días',checks.length,checks.map(e=>item(e.student_id,
      (Date.parse(e.scheduled_at)<Date.now()?'Sin recibir · ':'')+e.title+' · '+when(e.scheduled_at))))+
    metric('Cuestionarios recibidos sin revisar',questionnaires.length+intake.length,
      questionnaires.map(q=>item(q.student_id,q.title+' · '+when(q.submitted_at))).concat(intake.length?
        ['<p>'+intake.length+' solicitudes por admitir.</p><button type="button" data-action="nav" data-id="inbox">Abrir solicitudes</button>']:[]))+
    metric('Planes próximos a vencer',plans.length,plans.map(p=>item(p.student_id,p.title+' · '+p.ends_on)))+
    metric('Contrataciones próximas a vencer',expiry.length,expiry.map(p=>item(p.student_id,p.plan+' · '+p.due_on)))+
    metric('Pagos pendientes o vencidos',pending.length,pending.map(p=>item(p.student_id,p.plan+' · '+
      (p.offer_snapshot?'Pendiente de pago':paymentStatus(p)+' · '+p.due_on))))+
    metric('Ingresos registrados este mes',labels.join(' / ')||'0',income.map(p=>item(p.student_id,p.plan+' · '+money(p.amount,p.currency)+' · '+p.paid_on)))+
    '</div>';
}
