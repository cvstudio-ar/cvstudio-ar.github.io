import {db,run,esc,formValues,dateKey,when,whatsapp,routes,home,stateLabel,titleByKind} from './api.js';
import {editPlan,newest,currentPlans,planPreview,mountTrainingPreview,savePlan,printPlan,printTraining,printDelivery,printTracking} from './plans.js?v=estabilidad1';
import {makeBackup,legacyPicker} from './portability.js?v=privado3';
import {initialResponses,readAssigned,coachQuestionnaires,studentQuestionnaires,changeQuestionForm,
  assignQuestionnaire,submitQuestionnaire} from './questionnaires.js?v=1';
import {activityStatus,changeEvent,changePeriod,coachAgenda,controlKinds,dossierActivity,eventTypes,writeEvent} from './agenda.js?v=estabilidad1';
import {paymentsView,savePayment,voidPayment} from './billing.js?v=estabilidad1';
import {ars,assignOffer,coachCommerce,manageCommercial,readCommerce,renewalNotice,saveCollection,saveCommercialOffer,
  selectOffer,studentCommerce} from './commerce.js?v=planes3';
import {captureControlPhoto,compareControls,compressPhoto,pendingControls,progressView,reviewControl,saveControl,showControlPhoto} from './progress.js?v=camara1';
import {mountInitialPhotos} from './initial-photos.js?v=1';
import {chatHub,mountChat} from './chat.js?v=3';
import {connectPush,pushMarkup} from './web-push.js?v=1';
import {overview,trackingRows} from './overview.js?v=privado2';

const actionIcons={'new-plan':'add','new-template':'add','add-student':'add','plan-duplicate':'copy','plan-view':'templates','plan-print':'download','backup':'backup'};
const button=(label,action,id='',css='')=>'<button type="button" class="'+css+'" data-action="'+action+'" data-id="'+esc(id)+'">'+
  (window.fitIcon?.(action==='nav'?id:actionIcons[action]) || '')+esc(label)+'</button>';
const link=(label,url)=>'<a class="action" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+'</a>';
const option=(value,label,selected)=>'<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>';
const empty=text=>'<p class="muted">'+esc(text)+'</p>';
const records=(rows,render,message)=>rows.length?rows.map(render).join(''):empty(message);
const pane=(title,body)=>'<section class="panel"><h2>'+esc(title)+'</h2>'+body+'</section>';
const label=(text,html)=>'<label><span>'+esc(text)+'</span>'+html+'</label>';
const field=(name,labelText,type='text',extras='')=>label(labelText,'<input type="'+type+'" name="'+name+'" '+extras+'>');
const area=(name,labelText)=>label(labelText,'<textarea name="'+name+'" maxlength="2000"></textarea>');
const submit=(text)=>'<button type="submit" class="primary">'+esc(text)+'</button>';
const wrap=(name,body,submitText)=>'<form data-form="'+name+'">'+body+submit(submitText)+'</form>';
const planStates={draft:'Borrador',assigned:'Asignado',suspended:'Suspendido',template:'Plantilla'};
const dossierTabs={summary:'Resumen',personal:'Datos personales',questionnaires:'Cuestionarios',...titleByKind,
  activities:'Actividades',progress:'Controles y seguimiento',photos:'Fotografías y comparativas',payments:'Planes y pagos',messages:'Mensajería',history:'Historial'};
const normalizedName=value=>String(value??'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
function pupilStage(student,inbox){
  if(['paused','archived'].includes(student.status))return 'inactive';
  if(student.user_id)return student.status==='active'?'active':'evaluation';
  const invite=inbox.find(row=>row.student_id===student.id);
  return ({received:'received',sent:'sent',created:'created',questionnaire_pending:'questionnaire_pending'})[invite?.state]||'awaiting';
}
const pupilStates={active:'Alumno activo',inactive:'Alumno inactivo',evaluation:'Pendiente de admisión',
  received:'Cuestionario recibido',sent:'Invitación enviada · Registro pendiente',created:'Pendiente de compartir',
  questionnaire_pending:'Cuestionario pendiente',awaiting:'Pendiente de invitación'};
const notificationsQuery=(user)=>run(db.from('fit_notifications').select('*').eq('recipient',user.id).order('created_at',{ascending:false}).limit(50));
const modelPicker=()=>label('Modelo visual','<select name="model"><option value="masculino">Masculino</option><option value="femenino">Femenino</option></select>');

function invitationForm(student){
  return wrap('invite-existing','<div class="grid">'+
    field('email','Correo que usará el alumno','email','required maxlength="254"'+
      (student?.email?' readonly value="'+esc(student.email)+'"':''))+
    field('days','Validez de la invitación en días','number','min="1" step="1" value="7" required')+'</div>','Generar invitación');
}
function planShare(plan,student){
  if(!student || plan.status==='suspended')return '';
  const online=student.user_id && ['active','paused'].includes(student.status) && plan.status==='assigned';
  const message=online?'Hola. Ya podés consultar tu planificación de FEDE FIT en '+routes.student.href:
    'Hola. Te comparto tu planificación de FEDE FIT en el PDF adjunto.';
  return link(online?'Compartir acceso por WhatsApp':'Preparar WhatsApp para adjuntar PDF',whatsapp(student.phone,message));
}

function notices(rows,coach=false){
  return records(rows,row=>'<article><strong>'+esc(row.message)+'</strong><p class="muted">'+esc(when(row.created_at))+'</p>'+
    (coach&&row.student_id?button('Abrir expediente','student',row.student_id):'')+
    (row.read_at?'':button('Marcar como leída','mark',row.id))+'</article>','Todavía no hay notificaciones.');
}
function plansEnding(rows){
  const end=new Date();
  end.setTime(end.getTime()+7*86400000);
  return currentPlans(rows).filter(row=>row.ends_on && row.ends_on<=dateKey(end))
    .sort((a,b)=>a.ends_on.localeCompare(b.ends_on));
}
function upcomingChecks(rows){
  const now=Date.now(), limit=now+7*86400000;
  return rows.filter(row=>row.status==='pending' && controlKinds.includes(row.kind) &&
    Date.parse(row.scheduled_at)>=now && Date.parse(row.scheduled_at)<=limit);
}
const endingItems=(plans,studentName=()=>null)=>records(plans,row=>'<article><strong>'+esc(row.title)+'</strong><p>'+
  esc([titleByKind[row.kind],studentName(row.student_id),'Finaliza el '+row.ends_on].filter(Boolean).join(' · '))+'</p></article>',
  'No hay planes que finalicen en los próximos siete días.');

function deliveryForm(plans,student){
  const choices=Object.entries(titleByKind).map(([kind,title])=>label(title,'<select name="'+kind+'">'+option('','Omitir sección')+
    plans.filter(row=>row.kind===kind && ['draft','assigned'].includes(row.status)).map(row=>
      option(row.id,row.title+' · v'+row.revision+' · '+planStates[row.status])).join('')+'</select>')).join('');
  return '<p>Elegí los documentos para '+esc(student.name)+'. En el diálogo de impresión seleccioná Guardar como PDF.</p>'+
    wrap('delivery','<div class="grid">'+choices+'</div>'+area('instructions','Indicaciones generales (opcional)'),'Preparar PDF A4')+
    '<div class="actions">'+link('Preparar WhatsApp para adjuntar PDF',whatsapp(student.phone,'Hola. Te comparto tu planificación de FEDE FIT en el PDF adjunto.'))+'</div>';
}
function calendar(rows,checks=[]){
  const byEvent=new Map(checks.filter(c=>c.event_id).map(c=>[c.event_id,c]));
  return records(rows.filter(row=>row.status!=='cancelled'),row=>'<article class="agenda-activity" data-kind="'+esc(row.kind)+'"><strong>'+esc(row.title)+'</strong><p>'+
    esc([when(row.scheduled_at),eventTypes[row.kind],row.derived?row.label:activityStatus(row,byEvent.get(row.id))].filter(Boolean).join(' · '))+(row.reminder?' · Recordatorio':'')+'</p>'+
    (row.notes?'<p>'+esc(row.notes)+'</p>':'')+'</article>','Todavía no hay actividades.');
}
async function readStudent(id){
  const query=(table,order,ascending=false)=>run(db.from(table).select('*').eq('student_id',id).order(order,{ascending}));
  const [plans,events,checkins,questions,notes]=await Promise.all([
    query('fit_plans','created_at'),query('fit_events','scheduled_at',true),query('fit_checkins','recorded_on'),query('fit_questionnaires','received_at'),
    query('fit_notes','created_at')
  ]);
  return {plans,events,checkins,questions,notes};
}
const photoBucket=()=>db.storage.from('fede-fit-progress');
async function getPhotos(student) {
  if(!student.photo_consent)return [];
  return (await run(photoBucket().list(student.id,{limit:100,sortBy:{column:'created_at',order:'desc'}}))).filter(photo=>photo.id);
}
function photosSection(student,rows,uploads){
  if(!student.photo_consent)return '';
  return pane('Fotos de progreso',
    records(rows,row=>'<article><strong>'+esc(when(row.created_at))+'</strong><div class="actions">'+button('Ver foto privada','photo',row.name)+
        (uploads?button('Eliminar foto','photo-delete',row.name):'')+'</div><div class="photo-preview"></div></article>','Todavía no hay fotos de progreso.')+
    (uploads?wrap('photo',field('image','Foto de progreso con consentimiento','file','required accept="image/jpeg,image/png,image/webp"'),'Subir foto privada'):''));
}
async function photoAction(student,action,id,target){
  if(action==='photo'){
    const blob=await run(photoBucket().download(student.id+'/'+id));
    const image=document.createElement('img');
    image.alt='Foto privada de progreso';
    image.className='photo';
    image.src=URL.createObjectURL(blob);
    image.addEventListener('load',()=>URL.revokeObjectURL(image.src),{once:true});
    target.closest('article').querySelector('.photo-preview').replaceChildren(image);
  }else if(confirm('¿Eliminar esta foto de progreso?')){
    await run(photoBucket().remove([student.id+'/'+id]));
    return true;
  }
  return false;
}
async function uploadPhoto(student,form){
  await run(photoBucket().upload(student.id+'/'+crypto.randomUUID()+'.jpg',await compressPhoto(form.elements.image.files[0]),{contentType:'image/jpeg'}));
}
function profileForm(student){
  return wrap('profile','<div class="grid">'+field('name','Nombre','text','required maxlength="100" value="'+esc(student.name)+'"')+
    field('phone','WhatsApp','tel','maxlength="32" value="'+esc(student.phone)+'"')+
    label('Modelo visual','<select name="model">'+option('masculino','Masculino',student.model)+option('femenino','Femenino',student.model)+'</select>')+
    label('Estado','<select name="state">'+['evaluation','active','paused','archived'].map(value=>option(value,stateLabel[value],student.status)).join('')+'</select>')+'</div>'+
    '<label><input type="checkbox" name="allow" '+(student.allow_checkins?'checked':'')+'> Permitir que el alumno registre controles sin turno</label>'+
    '<label><input type="checkbox" name="photos" '+(student.photo_consent?'checked':'')+'> Registré el consentimiento para fotos privadas de progreso</label>','Guardar expediente');
}
function agendaCalendar(rows,month,selectedDay='') {
  const first=new Date(month+'-01T12:00:00Z'),year=first.getUTCFullYear(),m=first.getUTCMonth();
  const name=new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric',timeZone:'UTC'}).format(first);
  const offset=(first.getUTCDay()+6)%7,days=new Date(Date.UTC(year,m+1,0)).getUTCDate();
  const events=new Map();
  for(const row of rows){const key=dateKey(new Date(row.scheduled_at));events.set(key,(events.get(key)||0)+1);}
  return '<div class="fit-cal-head"><button type="button" data-action="month-prev" aria-label="Mes anterior">‹</button><h3>'+esc(name)+'</h3><button type="button" data-action="month-next" aria-label="Mes siguiente">›</button></div>'+
    '<div class="fit-calendar">'+['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(day=>'<div class="fit-cal-label">'+day+'</div>').join('')+
    Array.from({length:offset},()=>'<span></span>').join('')+
    Array.from({length:days},(_,i)=>{
      const id=month+'-'+String(i+1).padStart(2,'0');
      return '<button class="fit-day" type="button" data-action="agenda-day" data-id="'+id+'" aria-label="'+id+'"'+(selectedDay===id?' aria-current="date"':'')+'><b>'+(i+1)+'</b>'+(events.has(id)?'<span>'+events.get(id)+'</span>':'')+'</button>';
    }).join('')+'</div>';
}

function studentAgenda(rows,selected,mode,checks=[]){
  const pivot=new Date(selected+'T12:00:00Z');
  const start=new Date(pivot);
  const end=new Date(pivot);
  if(mode==='week'){
    start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
    end.setTime(start.getTime());
    end.setUTCDate(end.getUTCDate()+6);
  }
  const first=start.toISOString().slice(0,10),last=end.toISOString().slice(0,10);
  const month=selected.slice(0,7);
  const visible=rows.filter(row=>{
    const date=dateKey(new Date(row.scheduled_at));
    return mode==='month'?date.startsWith(month):date>=first&&date<=last;
  });
  const dateLabel=new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeZone:'UTC'});
  const period=mode==='week'?dateLabel.formatRange(start,end):dateLabel.format(pivot);
  const modes=[['day','Día'],['week','Semana'],['month','Mes']];
  const controls='<div class="actions" aria-label="Vista del calendario">'+modes.map(([id,label])=>
    '<button type="button" data-action="agenda-mode" data-id="'+id+'" aria-pressed="'+(mode===id)+'">'+label+'</button>').join('')+'</div>';
  const navigation=mode==='month'?agendaCalendar(rows,month,selected):
    '<div class="fit-cal-head"><button type="button" data-action="agenda-move" data-id="-1" aria-label="Período anterior">‹</button>'+
    '<h3>'+esc(period)+'</h3><button type="button" data-action="agenda-move" data-id="1" aria-label="Período siguiente">›</button></div>';
  return controls+navigation+calendar(visible,checks);
}
function planRecords(rows, mode, student){
  const upcoming=currentPlans(rows).map(row=>row.id);
  return records(newest(rows),row=>'<article><h3>'+esc(row.title)+'</h3><p>'+esc(titleByKind[row.kind])+
    ' · '+esc(planStates[row.status])+' · v'+row.revision+(upcoming.includes(row.id)?' · Vigente':'')+'</p><div class="actions">'+
    button('Ver / PDF','plan-view',row.id)+(mode==='coach'?button('Editar versión','plan-edit',row.id)+button('Duplicar','plan-duplicate',row.id)+
      (row.status==='assigned'?button('Suspender','plan-suspend',row.id):'')+
      (row.status!=='suspended'?button('Descargar PDF A4','plan-print',row.id):'')+
      planShare(row,student):'')+'</div></article>','Todavía no hay planes.');
}
function planView(plan,rows,student,coach){
  const history=rows.filter(row=>row.series_id===plan.series_id).sort((a,b)=>b.revision-a.revision);
  return pane('Plan',planPreview(plan,true)+'<div class="actions">'+(plan.kind==='training'?'':button('Exportar PDF A4','plan-print',plan.id))+
    (coach?planShare(plan,student):'')+
    '</div><h3>Historial</h3>'+history.map(row=>button('v'+row.revision+' · '+planStates[row.status],'plan-view',row.id)).join(' '));
}

export async function coachScreen(host,user,coach,feedback){
  let tab=location.hash==='#entrenamiento'?'training':'home';
  let selected=null,studentStatus='',studentSearch='',dossier='summary',addingStudent=false,cleanup=()=>{},comparison=()=>{},paymentId='';
  let tracking={};
  const agenda={date:dateKey(),mode:'month',student:'',kind:'',status:'',create:'',edit:''};
  const resetTracking=()=>{tracking={};paymentId='';};
  let model, revision=0,lastInvitation;
  const tabs={home:'Resumen',inbox:'Solicitudes',students:'Alumnos',training:'Entrenamiento',nutrition:'Alimentación',
    supplements:'Suplementación',calendar:'Calendario',progress:'Seguimiento',templates:'Plantillas',
    commerce:'Planes y precios',messages:'Mensajería',notifications:'Notificaciones',backup:'Datos y respaldos'};
  const noticeTab=new URLSearchParams(location.search).get('aviso');
  if(noticeTab&&Object.hasOwn(tabs,noticeTab))tab=noticeTab;
  const menu=[
    ['Alumnos y actividad',['home','inbox','students','calendar','progress']],
    ['Planificación',['training','nutrition','supplements','templates']],
    ['Gestión',['commerce','messages','notifications','backup']]
  ];
  async function refresh(){
    const [students,inbox,remotePlans,events,notifications,controls,payments,assigned,initialQuestions,offers,collection,conversations]=await Promise.all([
      run(db.from('fit_students').select('*').eq('coach_id',user.id).order('name')),
      run(db.rpc('fit_invite_inbox')),trackingRows('fit_plans','*',query=>query.eq('coach_id',user.id)),
      trackingRows('fit_events','*'),notificationsQuery(user),
      trackingRows('fit_checkins','id,student_id,event_id,reviewed_at,recorded_on,photo_positions'),
      trackingRows('fit_payments','*'),trackingRows('fit_assigned_questionnaires','id,student_id,title,assigned_at,submitted_at,reviewed_at'),
      trackingRows('fit_questionnaires','id,student_id,received_at,reviewed_at'),
      run(db.from('fit_commercial_offers').select('*').eq('coach_id',user.id).order('months').order('created_at')),
      run(db.from('fit_collection_settings').select('*').eq('coach_id',user.id).maybeSingle()),chatHub()
    ]);
    const owned=new Set(students.map(s=>s.id));
    const own=rows=>rows.filter(row=>owned.has(row.student_id));
    remotePlans.sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
    const remoteEvents=own(events).sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at));
    if(!selected || !students.some(x=>x.id===selected)) selected=students.find(x=>x.status!=='archived')?.id;
    model={students,inbox,remotePlans,remoteEvents,notifications,student:students.find(x=>x.id===selected),controls:own(controls),
      payments:own(payments).sort((a,b)=>b.due_on.localeCompare(a.due_on)),assigned:own(assigned),initialQuestions:own(initialQuestions),
      offers,collection,conversations,coachName:coach.display_name};
  }
  const content=()=>host.querySelector('#workspace');
  const studentList=()=>{
    const query=normalizedName(studentSearch.trim());
    const rows=model.students.filter(row=>normalizedName(row.name).includes(query)&&
      (!studentStatus||pupilStage(row,model.inbox)===studentStatus));
    return records(rows,row=>'<button type="button" class="dossier-pupil" data-action="student" data-id="'+esc(row.id)+'"'+
      (row.id===selected?' aria-current="true"':'')+'><strong>'+esc(row.name)+'</strong><small>'+
      esc(pupilStates[pupilStage(row,model.inbox)])+'</small></button>','No hay alumnos que coincidan con estos filtros.');
  };
  const intakeForm=()=>wrap('add-student','<div class="grid">'+field('name','Nombre y apellido','text','required maxlength="100"')+
    field('email','Correo electrónico','email','maxlength="254"')+field('phone','WhatsApp','tel','maxlength="32"')+
    modelPicker()+label('Plan comercial (opcional)','<select name="offer">'+option('','Sin asignar')+
      model.offers.filter(row=>row.visible&&!row.student_id).map(row=>option(row.id,row.name)).join('')+'</select>')+
    field('days','Validez del enlace, en días','number','min="1" step="1" value="7" required')+
    '</div><label><input type="checkbox" name="invite" checked> Preparar una invitación si ingresé el correo</label>'+
    '<p class="muted">Si dejás el correo vacío, podés seguir trabajando con el expediente y activar su portal más adelante.</p>','Guardar alumno');
  const invitationResult=(studentId=null)=>{
    if(!lastInvitation || lastInvitation.studentId!==studentId)return '';
    const {address,phone,token,sent}=lastInvitation;
    const message='Hola. Te invito a completar tu cuestionario inicial de FEDE FIT. Ingresá con el correo acordado: '+address;
    return '<article class="invitation-result"><a href="'+esc(address)+'">'+esc(address)+'</a><div class="actions">'+
      button('Copiar enlace','invite-copy')+link('Preparar mensaje en WhatsApp',whatsapp(phone,message))+
      (sent?'':'<button type="button" data-action="invite-mark" data-token="'+esc(token)+'">Marcar como enviada</button>')+'</div></article>';
  };
  function mount(){
    host.innerHTML='<div class="coach-layout"><aside class="coach-menu"><div class="coach-identity"><h1>Panel del entrenador</h1>'+
      '<p>'+esc(coach.display_name)+'</p></div><nav aria-label="Secciones del entrenador">'+menu.map(([group,keys])=>
      '<div class="coach-menu-group"><h2>'+group+'</h2>'+keys.map(key=>button(tabs[key],'nav',key)).join('')+'</div>').join('')+
      '</nav></aside><div class="coach-main"><header class="coach-context"><h2 id="coachSection"></h2>'+
      label('Expediente seleccionado','<select id="studentPicker"></select>')+
      '</header><div id="workspace" aria-labelledby="coachSection"></div></div></div>';
  }
  function bindView(){
    const view=content();
    delete view.dataset.plan;
    host.querySelector('#coachSection').textContent=tabs[tab];
    for(const item of host.querySelectorAll('nav [data-action="nav"]')){
      if(item.dataset.id===tab)item.setAttribute('aria-current','page');
      else item.removeAttribute('aria-current');
    }
    host.querySelector('#studentPicker').innerHTML=option('','Seleccioná un alumno',selected)+
      model.students.map(row=>option(row.id,row.name,selected)).join('');
    view.innerHTML='<p class="muted">Cargando sección…</p>';
  }
  async function draw(){
    const drawing=++revision;
    cleanup();cleanup=()=>{};comparison();comparison=()=>{};
    bindView();
    const {student,students,inbox,remotePlans,remoteEvents,notifications}=model;
    let body;
    if(tab==='home'){
      body=pane('Resumen',overview(model));
    }else if(tab==='inbox'){
      body=pane('Solicitudes',button('Agregar alumno','add-student','','primary')+
        records(inbox,row=>'<article><h3>'+esc(row.email)+'</h3><p>'+esc(stateLabel[row.state] || 'Invitación preparada')+
        '</p><p class="muted">'+[
          ['Creada',row.created_at],['Compartida',row.shared_at],['Registro activado',row.registered_at],['Cuestionario recibido',row.received_at],
          ['Admitida',row.accepted_at],['Revocada',row.revoked_at],['Vencimiento del enlace',row.expires_at]
        ].filter(([,date])=>date).map(([name,date])=>esc(name+' · '+when(date))).join('<br>')+'</p>'+
        (row.student_name?'<p>Expediente de '+esc(row.student_name)+'</p>':'')+
        (row.commercial_quote?'<p>Plan solicitado · '+esc(row.commercial_quote.name)+' · '+esc(ars(row.commercial_quote.total))+' · Pendiente de pago</p>':'')+
        (row.answers?'<details><summary>Ver cuestionario</summary>'+initialResponses(row.answers)+'</details>':'')+
        '<div class="actions">'+(row.state==='received'?button(row.student_id?'Aceptar y activar portal':'Aceptar y crear expediente','accept',row.id,'primary')+
        (row.phone?link('Confirmar recepción por WhatsApp',whatsapp(row.phone,'Hola. Recibí tu cuestionario de FEDE FIT. Voy a revisarlo.')):''):
        ['created','sent','questionnaire_pending'].includes(row.state)?button('Revocar enlace','revoke',row.id):'')+'</div></article>','Todavía no hay invitaciones.'));
    }else if(tab==='students'){
      const sidebar=pane('Alumnos',button('Agregar alumno','add-student','','primary')+
        field('studentSearch','Buscar por nombre','search','id="studentSearch" value="'+esc(studentSearch)+'"')+
        label('Filtrar por estado','<select id="studentStatus">'+option('','Todos',studentStatus)+
        Object.entries(pupilStates).map(([key,title])=>option(key,title,studentStatus)).join('')+'</select>')+
        '<div class="dossier-list" id="dossierList">'+studentList()+'</div>');
      let detailView=empty('Seleccioná un alumno o agregá uno desde el listado.');
      if(addingStudent){
        detailView=pane('Agregar alumno',intakeForm()+button('Volver al expediente','close-student-intake'));
      }else if(student){
        const rows=(table,columns='*')=>trackingRows(table,columns,q=>q.eq('student_id',student.id));
        const inviteMarkup=!student.user_id&&student.status!=='archived'?
          '<details class="portal-invitation"'+(lastInvitation?.studentId===student.id?' open':'')+'><summary>Preparar o renovar invitación</summary>'+
          '<p>Al admitir el cuestionario, la cuenta se vincula al expediente.</p>'+invitationForm(student)+
          '<div id="invitationResult">'+invitationResult(student.id)+'</div></details>':'';
        const intro=()=>rows('fit_questionnaires');
        let section;
        if(dossier==='summary'){
          const initial=(await intro()).find(row=>row.answers?.goals?.goal);
          const goal=initial?.answers.goals.goal||student.goal;
          const next=model.remoteEvents.find(row=>row.student_id===student.id&&row.status==='pending'&&Date.parse(row.scheduled_at)>Date.now());
          section=(goal?'<h3>Objetivo</h3><p class="tracking-note">'+esc(goal)+'</p>':'')+
            (next?'<h3>Próxima actividad</h3><p>'+esc(next.title+' · '+when(next.scheduled_at))+'</p>':'')+
            inviteMarkup+'<div class="actions">'+button('Preparar entrega completa en PDF','delivery','','primary')+'</div>';
        }else if(dossier==='personal'){
          const initial=(await intro()).find(row=>row.answers);
          const answers=initial?.answers||{};
          const values=[['Edad inicial',answers.personal?.age],['Estatura inicial (cm)',answers.evaluation?.height],
            ['Peso inicial (kg)',answers.evaluation?.weight],['Experiencia previa',answers.goals?.experience],
            ['Días y horarios informados',answers.goals?.availability],['Hábitos alimentarios iniciales',answers.habits?.food]];
          section=profileForm(student)+'<dl class="dossier-initial">'+values.filter(([,value])=>value!==''&&value!=null)
            .map(([name,value])=>'<div><dt>'+esc(name)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>'+inviteMarkup;
        }else if(dossier==='questionnaires'){
          const [initial,assigned]=await Promise.all([intro(),readAssigned(student.id)]);
          section=coachQuestionnaires(student,initial,assigned);
        }else if(titleByKind[dossier]){
          const plans=remotePlans.filter(row=>row.student_id===student.id&&row.kind===dossier);
          section=button('Crear plan','new-plan',dossier,'primary')+planRecords(plans,'coach',student);
        }else if(dossier==='activities'){
          section=calendar(remoteEvents.filter(row=>row.student_id===student.id&&row.status!=='cancelled'),model.controls)+
            button('Programar actividad','dossier-agenda',student.id);
        }else if(dossier==='progress'||dossier==='photos'){
          const [detail,photos,privateNotes]=await Promise.all([readStudent(student.id),dossier==='photos'?getPhotos(student):[],
            tracking.selected?trackingRows('fit_checkin_private','*',q=>q.eq('checkin_id',tracking.selected)):[]]);
          section=progressView(student,detail,{coach:true,...tracking,privateNotes})+
            (dossier==='photos'?photosSection(student,photos,student.status==='active'):'');
        }else if(dossier==='payments'){
          const payments=model.payments.filter(row=>row.student_id===student.id);
          section=paymentsView(student,payments,payments.find(row=>row.id===paymentId),assignOffer(student,model.offers));
        }else if(dossier==='messages'){
          section='<div id="coachChat"></div>';
        }else{
          const notes=await rows('fit_notes');
          section=calendar(dossierActivity(model,student.id),model.controls)+'<h3>Notas privadas del entrenador</h3>'+
            records(notes,row=>'<p>'+esc(row.body)+'</p>','Sin notas.')+wrap('note',area('body','Nueva nota'),'Guardar nota');
        }
        const navigation='<nav class="dossier-tabs" aria-label="Secciones del expediente">'+Object.entries(dossierTabs).map(([key,title])=>
          '<button type="button" data-action="dossier-tab" data-id="'+key+'"'+(key===dossier?' aria-current="page"':'')+'>'+esc(title)+'</button>').join('')+'</nav>';
        detailView=pane(student.name,'<p class="muted">'+esc(student.email||'Sin correo registrado')+' · '+
          esc(pupilStates[pupilStage(student,inbox)])+'</p>'+navigation+
          '<section aria-label="'+esc(dossierTabs[dossier])+'" class="dossier-content">'+section+'</section>');
      }
      body='<div class="coach-columns dossier-layout">'+sidebar+detailView+'</div>';
    }else if(titleByKind[tab]){
      const plans=student?remotePlans.filter(row=>row.student_id===student.id && row.kind===tab):[];
      body=pane(titleByKind[tab],button('Crear plan','new-plan',tab,'primary')+
        (student&&!student.user_id?'<p class="muted">Este expediente aún no tiene portal. Podés descargar y compartir planes en PDF. Para reservar un plan para uso interno, guardalo como borrador.</p>':'')+
        planRecords(plans,'coach',student));
    }else if(tab==='templates'){
      body=pane('Plantillas','<div class="actions">'+Object.entries(titleByKind).map(([key,title])=>button('Nueva plantilla · '+title,'new-template',key)).join('')+'</div>'+
        planRecords(remotePlans.filter(row=>row.status==='template'),'coach',student));
    }else if(tab==='calendar'){
      body=pane('Calendario general',coachAgenda(model,agenda));
    }else if(tab==='progress'){
      if(!student){body=pane('Seguimiento',empty('Seleccioná un expediente.'));}
      else{
        const [detail,photos,privateNotes]=await Promise.all([readStudent(student.id),getPhotos(student),
          tracking.selected?trackingRows('fit_checkin_private','*',q=>q.eq('checkin_id',tracking.selected)):[]]);
        body=pane('Seguimiento de '+student.name,progressView(student,detail,{coach:true,...tracking,privateNotes}))+photosSection(student,photos,student.status==='active');
      }
    }else if(tab==='commerce'){
      body=coachCommerce(model,host.dataset.permission==='view');
    }else if(tab==='messages'){
      body=pane('Mensajería','<div id="coachChat"></div>');
    }else if(tab==='notifications'){
      body=pane('Notificaciones',pushMarkup()+notices(notifications,true));
    }else{
      body=pane('Datos y respaldos','<p>Descargá un respaldo privado de tu espacio. Incluye expedientes, registros y fotos privadas vigentes. Guardalo en un lugar seguro.</p>'+
        button('Descargar respaldo','backup','','primary')+'<h3>Datos del editor anterior</h3><p>Elegí qué expediente importar. El original se conserva en el navegador y los planes importados quedan como borradores.</p><div id="migration"></div>'+
        '<details class="legacy-tools"><summary>Herramientas del editor anterior</summary><p>Abrí la copia local para recuperar un respaldo, una rutina o una foto que guardaste antes de usar el panel privado.</p>'+
        link('Abrir editor local',new URL('?modo-local=1&rutina=1',home).href)+'</details>');
    }
    if(drawing!==revision)return;
    content().innerHTML=body;
    const chat=content().querySelector('#coachChat');
    if(chat)cleanup=mountChat(chat,{user,students:tab==='students'?[student]:students,coach:true,initialStudent:selected,
      changed:id=>{selected=id;model.student=model.students.find(row=>row.id===id);},feedback});
    if(tab==='notifications')connectPush(content());
    if(tab==='backup') legacyPicker(content().querySelector('#migration'),feedback,update);
  }
  const update=async(message)=>{
    const view=revision;
    await refresh();
    if(view===revision)await draw();
    if(message)feedback(message);
  };
  const change=event=>{
    const questionnaire=event.target.closest('form[data-form="assign-questionnaire"]');
    if(questionnaire&&event.target.name==='kind'){changeQuestionForm(questionnaire,'kind',event.target);return;}
    const agendaFilter={agendaStudent:'student',agendaKind:'kind',agendaStatus:'status'}[event.target.id];
    if(agendaFilter){
      agenda[agendaFilter]=event.target.value;
      agenda.create='';agenda.edit='';
      draw().catch(error=>feedback(error.message,true));return;
    }
    if(event.target.id==='studentStatus'){
      studentStatus=event.target.value;
      draw().catch(error=>feedback(error.message,true));
      return;
    }
    if(event.target.id!=='studentPicker')return;
    selected=event.target.value;
    resetTracking();
    model.student=model.students.find(row=>row.id===selected);
    draw().catch(error=>feedback(error.message,true));
  };
  const searchStudents=event=>{
    if(event.target.id!=='studentSearch')return;
    studentSearch=event.target.value;
    content().querySelector('#dossierList').innerHTML=studentList();
  };
  async function click(event){
    const target=event.target.closest('button');
    if(!target)return;
    const {action,id}=target.dataset;
    const {remotePlans,student}=model;
    try{
      if(target.dataset.trainingPdf!==undefined){
        const plan=remotePlans.find(row=>row.id===content().dataset.plan);
        if(plan)printTraining(plan,target.dataset.trainingPdf);return;
      }
      if(!action)return;
      if(action==='add-student'||action==='close-student-intake'){
        addingStudent=action==='add-student';tab='students';await draw();
        if(addingStudent)content().querySelector('[data-form="add-student"] [name="name"]')?.focus();return;
      }
      if(action==='dossier-tab'){dossier=id;addingStudent=false;await draw();return;}
      if(action==='dossier-agenda'){
        tab='calendar';agenda.student=id;agenda.create='event';agenda.edit='';await draw();return;
      }
      if(action==='quick-payment'){
        if(!model.student)throw new Error('Agregá o seleccioná un alumno primero.');
        tab='students';dossier='payments';addingStudent=false;await draw();
        content().querySelector('#dossier-payments>details').open=true;return;
      }
      if(action==='quick-control'){
        tab='calendar';agenda.student=model.student?.id||'';agenda.create='control';agenda.edit='';await draw();return;
      }
      if(action==='payment-void'||action==='payment-remove'){
        const paid=action==='payment-void';
        if(!confirm(paid?'¿Anular este pago interno? No se realizará una devolución.':'¿Retirar este registro pendiente del plan y los indicadores?'))return;
        target.disabled=true;
        try{await voidPayment(id,paid);paymentId='';await update(paid?'Pago anulado.':'Registro pendiente retirado.');}
        finally{target.disabled=false;}
        return;
      }
      if(action==='commerce-cancel'){
        if(!confirm('¿Cancelar esta solicitud pendiente?'))return;
        target.disabled=true;
        try{await manageCommercial(id,'cancel');await update('Solicitud cancelada.');}
        finally{target.disabled=false;}
        return;
      }
      if(action==='commerce-dossier'){
        selected=id;model.student=model.students.find(row=>row.id===id);tab='students';dossier='payments';addingStudent=false;resetTracking();
        await draw();content().querySelector('#dossier-payments')?.scrollIntoView({block:'start'});return;
      }
      if(action==='question-add'||action==='question-remove'){
        changeQuestionForm(target.form,action,target);return;
      }
      if(action==='review-questionnaire'||action==='review-initial'){
        target.disabled=true;
        try{
          await run(db.rpc('fit_review_questionnaire',{p_id:id,p_initial:action==='review-initial'}));
          await update('Cuestionario marcado como revisado.');
        }finally{target.disabled=false;}
        return;
      }
      if(action==='nav'){
        tab=id;
        if(id==='commerce'||id==='home')await refresh();
        if(id==='inbox')model.inbox=await run(db.rpc('fit_invite_inbox'));
        if(id==='notifications')model.notifications=await notificationsQuery(user);
        await draw();
        if(matchMedia('(max-width: 850px)').matches)host.querySelector('#coachSection').scrollIntoView();
        else window.scrollTo(0,0);
        return;
      }
      if(action==='student'){resetTracking();selected=id;model.student=model.students.find(row=>row.id===id);tab='students';dossier=target.dataset.dossier||'summary';addingStudent=false;await draw();return;}
      if(action==='delivery' && student){
        revision++;
        cleanup();cleanup=()=>{};
        const available=remotePlans.filter(row=>row.student_id===student.id);
        content().innerHTML=pane('Entrega completa',deliveryForm(available,student)+
          '<div class="actions">'+button('Volver al expediente','student',student.id)+'</div>');
        return;
      }
      if(action==='mark'){await run(db.from('fit_notifications').update({read_at:new Date().toISOString()}).eq('id',id));await update();return;}
      if(action==='backup'){await makeBackup(user,model);feedback('Respaldo descargado.');return;}
      if(action==='accept'){
        selected=await run(db.rpc('fit_accept_invite',{p_id:id}));lastInvitation=null;tab='students';dossier='questionnaires';addingStudent=false;
        await update('Solicitud aceptada. El expediente está vinculado.');return;
      }
      if(action==='revoke'){await run(db.rpc('fit_revoke_invite',{p_id:id}));lastInvitation=null;await update('Invitación revocada.');return;}
      if(action==='invite-copy' && lastInvitation){
        try{await navigator.clipboard.writeText(lastInvitation.address);feedback('Enlace copiado.');}
        catch{window.prompt('Copiá este enlace de invitación:',lastInvitation.address);}
        return;
      }
      if(action==='invite-mark'){
        const token=target.dataset.token;
        await run(db.rpc('fit_share_invite',{p_token:token}));
        if(lastInvitation?.token===token)lastInvitation.sent=true;
        await update('Marcaste la invitación como enviada.');return;
      }
      if(action.startsWith('agenda-')){
        if(action==='agenda-mode-overview')agenda.mode=id;
        if(action==='agenda-period')agenda.date=changePeriod(agenda.date,agenda.mode,Number(id));
        if(action==='agenda-day-overview'){agenda.date=id;agenda.mode='day';}
        if(action==='agenda-today')agenda.date=dateKey();
        if(action==='agenda-create'){agenda.create=id;agenda.edit='';}
        if(action==='agenda-edit-open'){agenda.edit=id;agenda.create='';}
        if(action==='agenda-close'){agenda.edit='';agenda.create='';}
        if(action==='agenda-done'||action==='agenda-remove'){
          if(action==='agenda-remove'&&!confirm('¿Retirar esta actividad del calendario?'))return;
          await changeEvent(id,action==='agenda-remove'?'cancel':'done');
          await update('Calendario actualizado.');return;
        }
        await draw();return;
      }
      if(action==='control-photo'&&student){await showControlPhoto(student,id,target.dataset.position,target);return;}
      if(['control-open','control-start','control-edit','control-close'].includes(action)){
        const row=model.controls.find(c=>c.id===id);
        if(row&&row.student_id!==student?.id){
          selected=row.student_id;model.student=model.students.find(s=>s.id===selected);
        }
        if(tab==='calendar')tab='progress';
        tracking=action==='control-start'?{chosen:id}:action==='control-close'?{}:{selected:id,editing:action==='control-edit'};
        await draw();
        content().querySelector('.tracking-section h3')?.scrollIntoView({block:'start'});
        return;
      }
      if(action==='payment-edit'||action==='payment-cancel'){
        paymentId=action==='payment-edit'?id:'';
        await draw();content().querySelector('[data-form="membership-payment"]')?.scrollIntoView({block:'nearest'});return;
      }
      if(action.startsWith('photo')){if(await photoAction(student,action,id,target))await update('Foto eliminada.');return;}
      if(action==='new-plan'||action==='new-template'){
        revision++;
        cleanup();cleanup=editPlan(content(),{kind:id,student_id:action==='new-plan'?student?.id:null},
          model.students,update,feedback)||(()=>{});return;
      }
      const plan=remotePlans.find(row=>row.id===id);
      if(!plan)return;
      if(action==='plan-view'){revision++;cleanup();content().dataset.plan=id;content().innerHTML=planView(plan,remotePlans,model.students.find(row=>row.id===plan.student_id),true);mountTrainingPreview(content(),plan);return;}
      if(action==='plan-print'){if(plan.kind==='training')printTraining(plan,'all');else printPlan(plan);return;}
      if(action==='plan-suspend'){
        if(!confirm('¿Suspender este plan a partir de hoy?'))return;
        await savePlan({...plan,starts_on:dateKey(),ends_on:null},{},'suspended');await update('Plan suspendido.');return;
      }
      if(action==='plan-edit'||action==='plan-duplicate'){
        revision++;
        const editing=action==='plan-edit'?plan:{...plan,series_id:null,revision:0,student_id:student?.id || null,title:plan.title+' (copia)'};
        if(action==='plan-duplicate' && plan.kind==='training' && editing.student_id!==plan.student_id){
          editing.payload=structuredClone(plan.payload);
          for(const day of editing.payload.days || []){
            day.routine.student=student?.name || '';
            if(student?.model)day.routine.modelSex=student.model;
          }
        }
        cleanup();cleanup=editPlan(content(),editing,model.students,update,feedback)||(()=>{});
      }
    }catch(error){feedback(error.message,true);}
  }
  async function submitData(event){
    const form=event.target,kind=form.dataset.form;
    if(!kind)return;
    event.preventDefault();
    const data=formValues(form),student=model.student,button=event.submitter;
    button.disabled=true;
    try{
      if(kind==='commerce-offer'||kind==='commerce-collection'){
        if(kind==='commerce-offer')await saveCommercialOffer(form);
        else await saveCollection(form,user.id,model.collection);
        await update(kind==='commerce-offer'?'Plan comercial guardado.':'Datos de cobro guardados.');return;
      }
      if(kind==='commerce-assign'||kind==='commerce-payment'){
        if(kind==='commerce-assign'){
          if(student?.id!==form.dataset.student)throw new Error('Volvé a abrir el expediente antes de asignar.');
          await selectOffer(form);
        }else await manageCommercial(form.dataset.id,form.dataset.mode,form);
        await update(kind==='commerce-assign'?'Plan asignado. Pendiente de pago.':
          form.dataset.mode==='confirm'?'Pago confirmado y período registrado.':'Pago y vencimiento actualizados.');
        content().querySelector('#dossier-payments')?.scrollIntoView({block:'start'});return;
      }
      if(kind==='assign-questionnaire'){
        if(student?.id!==form.dataset.student)throw new Error('Volvé a abrir el expediente antes de asignar.');
        await assignQuestionnaire(form);
        await update('Cuestionario asignado en el portal.');return;
      }
      if(kind==='agenda-add'||kind==='agenda-edit'){
        await writeEvent(form);
        agenda.date=data.when.slice(0,10);agenda.create='';agenda.edit='';
        await update('Calendario actualizado.');return;
      }
      if(kind==='tracking-control'){
        if(student?.id!==form.dataset.student)throw new Error('Volvé a abrir el expediente antes de guardar.');
        const id=await saveControl(form);tracking={selected:id};
        await update('Control guardado.');return;
      }
      if(kind==='tracking-review'){
        await reviewControl(form);tracking={selected:form.dataset.id};
        await update('Revisión guardada.');return;
      }
      if(kind==='membership-payment'){
        if(student?.id!==form.dataset.student)throw new Error('Volvé a abrir el expediente antes de guardar.');
        await savePayment(form);paymentId='';
        await update('Pago guardado.');return;
      }
      if(kind==='tracking-compare'){
        const target=form.parentElement.querySelector('[data-comparison]');
        const [detail,privateNotes]=await Promise.all([readStudent(student.id),
          trackingRows('fit_checkin_private','*',q=>q.in('checkin_id',[data.before,data.after]))]);
        const dispose=await compareControls(form,student,detail.checkins,target,printTracking,privateNotes);
        if(target.isConnected){comparison();comparison=dispose;}else dispose();
        return;
      }
      if(kind==='delivery'){
        if(!student)throw new Error('Seleccioná un expediente.');
        const selection=Object.keys(titleByKind).map(key=>model.remotePlans.find(row=>row.id===data[key] &&
          row.kind===key && row.student_id===student.id && ['draft','assigned'].includes(row.status))).filter(Boolean);
        const instructions=data.instructions.trim();
        if(!selection.length&&!instructions)throw new Error('Elegí por lo menos un documento o escribí indicaciones generales.');
        await printDelivery(student,selection,instructions);return;
      }
      if(kind==='add-student'){
        const email=data.email.trim().toLowerCase();
        const existing=email&&model.students.find(row=>row.email?.toLowerCase()===email);
        if(existing){
          selected=existing.id;model.student=existing;addingStudent=false;dossier='summary';await draw();
          feedback('Ese correo ya tiene un expediente. Se abrió el alumno existente.');return;
        }
        const {student_id,token}=await run(db.rpc('fit_add_student',{p_name:data.name,p_email:email,p_phone:data.phone,p_model:data.model,
          p_offer:data.offer||null,p_days:email&&data.invite?Number(data.days):null}));
        selected=student_id;dossier='summary';addingStudent=false;
        if(token){
          const address=new URL(routes.invite);address.hash='invitacion='+token;
          lastInvitation={studentId:student_id,phone:data.phone,address:address.href,token};
        }
        await update(token?'Alumno agregado. La invitación está lista para compartir.':'Alumno agregado.');return;
      }
      if(kind==='invite-existing'){
        const token=await run(db.rpc('fit_invite_student',{p_email:data.email,p_days:Number(data.days),p_student:student.id}));
        const address=new URL(routes.invite);address.hash='invitacion='+token;
        lastInvitation={studentId:student.id,phone:student.phone,address:address.href,token};
        await update('Invitación individual generada.');
        return;
      }
      if(kind==='profile')await run(db.from('fit_students').update({name:data.name,phone:data.phone,model:data.model,status:data.state,allow_checkins:data.allow==='on',photo_consent:data.photos==='on'}).eq('id',student.id));
      if(kind==='note')await run(db.from('fit_notes').insert({student_id:student.id,body:data.body}));
      if(kind==='photo')await uploadPhoto(student,form);
      await update('Cambios guardados.');
    }catch(error){feedback(error.message,true);}finally{button.disabled=false;}
  }
  await refresh();mount();await draw();
  const chatDossier=event=>{selected=event.detail;model.student=model.students.find(row=>row.id===selected);
    tab='students';dossier='summary';addingStudent=false;resetTracking();draw().catch(error=>feedback(error.message,true));};
  host.addEventListener('fit-chat-dossier',chatDossier);
  host.addEventListener('click',click);host.addEventListener('submit',submitData);host.addEventListener('change',change);host.addEventListener('input',searchStudents);
  return ()=>{cleanup();comparison();host.removeEventListener('click',click);host.removeEventListener('submit',submitData);
    host.removeEventListener('change',change);host.removeEventListener('input',searchStudents);host.removeEventListener('fit-chat-dossier',chatDossier);};
}

export async function studentScreen(host,user,feedback){
  let tab='home',student,detail,notifications,contact,photos=[],assigned=[],openPlan,agendaDate=dateKey(),agendaMode='month',commerce,tracking={};
  let chatCleanup=()=>{},unreadMessages=0;
  const tabs={home:'Hoy',training:'Entrenamiento',nutrition:'Alimentación',supplements:'Suplementación',calendar:'Calendario',
    progress:'Evolución',questionnaires:'Cuestionarios',commerce:'Planes y contratación',messages:'Mensajes',notifications:'Avisos'};
  const noticeTab=new URLSearchParams(location.search).get('aviso');
  const requestedPlan=/^#planes-(1|3|6)$/.exec(location.hash)?.[1];
  const requestedOffer=/^#plan-([a-f0-9-]{36})$/i.exec(location.hash)?.[1];
  if(requestedOffer||requestedPlan)tab='commerce';
  if(noticeTab&&Object.hasOwn(tabs,noticeTab))tab=noticeTab;
  async function read(){
    student=await run(db.from('fit_students').select('*').eq('user_id',user.id).maybeSingle());
    if(!student)return;
    [detail,notifications,contact,photos,assigned,commerce,unreadMessages]=await Promise.all([
      readStudent(student.id),notificationsQuery(user),run(db.rpc('fit_coach_contact')),getPhotos(student),readAssigned(student.id),readCommerce(),
      chatHub().then(rows=>Number(rows.find(row=>row.student_id===student.id)?.unread||0))
    ]);
  }
  function render(){
    chatCleanup();chatCleanup=()=>{};
    if(!student){
      host.innerHTML=pane('Mi espacio','<p>Tu cuenta todavía no está vinculada a un expediente. Si recibiste una invitación, abrí ese enlace para completar el cuestionario.</p>');return;
    }
    const unread=notifications.filter(row=>!row.read_at).length;
    const checks=upcomingChecks(detail.events);
    const ending=plansEnding(detail.plans);
    const membershipReminder=renewalNotice(commerce);
    const noticeCount=unread+checks.length+ending.length+Number(!!membershipReminder);
    host.innerHTML='<section class="panel"><h1>'+esc(student.name)+'</h1><p>'+esc(stateLabel[student.status])+'</p>'+
      (contact?.whatsapp?link('Contactar a mi entrenador',whatsapp(contact.whatsapp,'Hola, te contacto desde mi espacio privado de FEDE FIT.')):'')+
      '<nav aria-label="Mi espacio">'+Object.entries(tabs).map(([key,text])=>'<button type="button" data-action="nav" data-id="'+key+'"'+
      (tab===key?' aria-current="page"':'')+'>'+text+(key==='notifications'&&noticeCount?
        '<span class="notice-count" aria-label="'+noticeCount+' avisos pendientes">'+noticeCount+'</span>':
        key==='messages'&&unreadMessages?'<span class="notice-count" aria-label="'+unreadMessages+' mensajes sin leer">'+unreadMessages+'</span>':'')+
      '</button>').join('')+'</nav></section><div id="studentWorkspace"></div>';
    const available=currentPlans(detail.plans);
    const entry=detail.plans.find(row=>row.id===openPlan);
    let body;
    if(entry){body=button('Volver','back')+planView(entry,detail.plans,student,false);}
    else if(tab==='home'){
      const upcoming=detail.events.filter(row=>row.status==='pending' && new Date(row.scheduled_at)>new Date()).slice(0,4);
      const goal=detail.questions.find(row=>row.answers?.goals?.goal)?.answers.goals.goal||student.goal;
      const next=pendingControls(detail.events).find(e=>Date.parse(e.scheduled_at)>=Date.now());
      body=(goal?pane('Objetivo de entrenamiento','<p>'+esc(goal)+'</p>'):'')+
        studentCommerce(commerce,{overview:true})+
        (next?pane('Próximo control',calendar([next],detail.checkins)+(student.status==='active'?button('Completar control','control-start',next.id):'')):'')+
        pane('Planes vigentes',planRecords(available,'student'))+pane('Próximas actividades',calendar(upcoming,detail.checkins));
    }else if(titleByKind[tab]){
      body=pane(titleByKind[tab],'<h3>Vigentes</h3>'+planRecords(available.filter(row=>row.kind===tab),'student')+
        '<h3>Historial</h3>'+records(detail.plans.filter(row=>row.kind===tab),row=>'<article>'+esc(row.title+' · v'+row.revision)+' '+button('Abrir','plan-view',row.id)+'</article>','Sin versiones anteriores.'));
    }else if(tab==='calendar'){
      body=pane('Calendario',studentAgenda(detail.events.filter(row=>row.status!=='cancelled'),agendaDate,agendaMode,detail.checkins));
    }else if(tab==='questionnaires'){
      body=pane('Cuestionarios',studentQuestionnaires(detail.questions,assigned));
    }else if(tab==='messages'){
      body=pane('Mensajes','<div id="studentChat"></div>');
    }else if(tab==='commerce'){
      body=studentCommerce(commerce)||pane('Planes y contratación',empty('La contratación no está disponible para este expediente.'));
    }else if(tab==='progress'){
      const enabled=student.allow_checkins && student.status==='active';
      body=pane('Controles y evolución','<div id="initial-photos"></div>'+progressView(student,detail,tracking))+
        photosSection(student,photos,enabled);
    }else{
      body=pane('Notificaciones',pushMarkup()+notices(notifications))+
        (membershipReminder?pane('Vencimientos del servicio',membershipReminder):'')+
        (checks.length?pane('Próximos controles',calendar(checks,detail.checkins)):'')+
        (ending.length?pane('Planes próximos a vencer',endingItems(ending)):'');
    }
    host.querySelector('#studentWorkspace').innerHTML=body;
    if(entry)mountTrainingPreview(host.querySelector('#studentWorkspace'),entry);
    else if(tab==='progress')mountInitialPhotos(host.querySelector('#initial-photos'),{student:student.id}).catch(error=>feedback(error.message,true));
    else if(tab==='messages')chatCleanup=mountChat(host.querySelector('#studentChat'),{user,students:[student],feedback});
    else if(tab==='notifications')connectPush(host.querySelector('#studentWorkspace'));
  }
  async function click(event){
    const target=event.target.closest('button');
    if(!target||!student)return;
    const {action,id}=target.dataset;
    try{
      if(action==='control-camera'){await captureControlPhoto(target,id);return;}
      if(target.dataset.trainingPdf!==undefined && openPlan){
        const row=detail.plans.find(plan=>plan.id===openPlan);
        printTraining(row,target.dataset.trainingPdf);return;
      }
      if(action==='nav'){tab=id;openPlan=null;tracking={};await read();render();return;}
      if(action==='commerce-cancel'){
        if(!confirm('¿Cancelar tu solicitud de plan?'))return;
        target.disabled=true;
        try{await manageCommercial(id,'cancel');await read();render();feedback('Solicitud cancelada.');}
        finally{target.disabled=false;}
        return;
      }
      if(action==='control-photo'){await showControlPhoto(student,id,target.dataset.position,target);return;}
      if(['control-open','control-start','control-close'].includes(action)){
        tracking=action==='control-start'?{chosen:id}:action==='control-open'?{selected:id}:{};
        tab='progress';render();host.querySelector('[data-form="tracking-control"], .tracking-section')?.scrollIntoView({block:'start'});return;
      }
      if(action==='back'){openPlan=null;render();return;}
      if(action==='plan-view'){openPlan=id;render();return;}
      if(action==='plan-print'){
        const row=detail.plans.find(plan=>plan.id===id);
        if(row)printPlan(row);return;
      }
      if(action==='mark'){
        await run(db.from('fit_notifications').update({read_at:new Date().toISOString()}).eq('id',id));await read();render();return;
      }
      if(action==='agenda-day'){agendaDate=id;agendaMode='day';render();return;}
      if(action==='agenda-mode'){agendaMode=id;render();return;}
      if(action==='agenda-move'){
        const next=new Date(agendaDate+'T12:00:00Z');
        next.setUTCDate(next.getUTCDate()+Number(id)*(agendaMode==='week'?7:1));
        agendaDate=next.toISOString().slice(0,10);render();return;
      }
      if(action==='month-prev'||action==='month-next'){
        const next=new Date(agendaDate.slice(0,7)+'-01T12:00:00Z');
        next.setUTCMonth(next.getUTCMonth()+(action==='month-next'?1:-1));
        agendaDate=next.toISOString().slice(0,10);render();return;
      }
      if(action==='photo'||action==='photo-delete')if(await photoAction(student,action,id,target)){await read();render();}
    }catch(error){feedback(error.message,true);}
  }
  async function submitData(event){
    const kind=event.target.dataset.form;
    if(!kind)return;
    event.preventDefault();
    event.submitter.disabled=true;
    try {
      if(kind==='commerce-select'){
        await selectOffer(event.target);await read();render();feedback('Solicitud enviada. Revisá los datos de cobro.');return;
      }
      if(kind==='submit-questionnaire'){
        await submitQuestionnaire(event.target);
        await read();render();feedback('Cuestionario enviado.');return;
      }
      if(kind==='tracking-control'){
        const id=await saveControl(event.target);
        tracking={selected:id};await read();render();feedback('Control enviado.');return;
      }
      if(kind==='photo')await uploadPhoto(student,event.target);
      await read();render();feedback('Registro guardado.');
    }catch(error){feedback(error.message,true);}finally{event.submitter.disabled=false;}
  }
  await read();render();
  if((requestedOffer||requestedPlan) && tab==='commerce' && student){
    history.replaceState(null,'',location.pathname+location.search);
    const card=requestedOffer?'[data-offer-id="'+requestedOffer+'"]':'[data-plan-months="'+requestedPlan+'"]';
    const selection=host.querySelector(card+' button:not([disabled])');
    selection?.focus();
  }
  host.addEventListener('click',click);host.addEventListener('submit',submitData);
  return ()=>{chatCleanup();host.removeEventListener('click',click);host.removeEventListener('submit',submitData);};
}
