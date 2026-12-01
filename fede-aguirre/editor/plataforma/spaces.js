import {db,run,esc,formValues,dateKey,when,whatsapp,routes,home,stateLabel,titleByKind} from './api.js';
import {editPlan,newest,currentPlans,planPreview,savePlan,printPlan,printTraining,printDelivery} from './plans.js?v=combinadas1';
import {makeBackup,legacyPicker} from './portability.js?v=cuestionarios1';
import {initialResponses,readAssigned,coachQuestionnaires,studentQuestionnaires,changeQuestionForm,
  assignQuestionnaire,submitQuestionnaire} from './questionnaires.js?v=1';

const actionIcons={'new-plan':'add','new-template':'add','plan-duplicate':'copy','plan-view':'templates','plan-print':'download','backup':'backup'};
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
const eventTypes={training:'Entrenamiento programado',checkin:'Control',measurement:'Mediciones',plan:'Actualización de plan',nutrition:'Revisión de alimentación',supplements:'Revisión de suplementación'};
const eventStates={pending:'Pendiente',done:'Realizada',cancelled:'Cancelada'};
const planStates={draft:'Borrador',assigned:'Asignado',suspended:'Suspendido',template:'Plantilla'};
const notificationsQuery=(user)=>run(db.from('fit_notifications').select('*').eq('recipient',user.id).order('created_at',{ascending:false}).limit(50));
const modelPicker=()=>label('Modelo visual','<select name="model"><option value="masculino">Masculino</option><option value="femenino">Femenino</option></select>');

function invitationForm(student){
  return wrap(student?'invite-existing':'invite','<div class="grid">'+
    field('email','Correo que usará el alumno','email','required maxlength="254"'+
      (student?.email?' readonly value="'+esc(student.email)+'"':''))+
    (student?'':field('phone','WhatsApp con código de país','tel','maxlength="32"'))+
    field('days','Validez en días','number','min="1" max="14" value="7" required')+'</div>','Generar invitación');
}
function planShare(plan,student){
  if(!student || plan.status==='suspended')return '';
  const online=student.user_id && ['active','paused'].includes(student.status) && plan.status==='assigned';
  const message=online?'Hola. Ya podés consultar tu planificación de FEDE FIT en '+routes.student.href:
    'Hola. Te comparto tu planificación de FEDE FIT en el PDF adjunto.';
  return link(online?'Compartir acceso por WhatsApp':'Preparar WhatsApp para adjuntar PDF',whatsapp(student.phone,message));
}

function checkinForm(){
  return wrap('checkin','<div class="grid">'+field('date','Fecha','date','required value="'+dateKey()+'" max="'+dateKey()+'"')+
    field('weight','Peso (kg, opcional)','number','min="20" max="350" step=".1"')+field('waist','Cintura (cm, opcional)','number','min="30" max="300" step=".1"')+
    field('adherence','Cumplimiento (%)','number','min="0" max="100"')+'</div>'+area('notes','Observaciones (opcional)'),'Guardar control');
}
async function registerCheckin(student,data) {
  const value=key=>data[key] ? Number(data[key]) : null;
  await run(db.from('fit_checkins').insert({
    student_id:student.id,recorded_on:data.date,weight:value('weight'),waist:value('waist'),adherence:value('adherence'),notes:data.notes
  }));
}
function stats(rows) {
  const dataset=rows.filter(row=>row.weight!==null).slice(0,24).reverse();
  const values=dataset.map(row=>Number(row.weight)),low=Math.min(...values), high=Math.max(...values);
  const labels=dataset.map(row=>row.recorded_on+' '+row.weight+' kg').join(', ');
  const coordinates=values.map((v,i)=>(24+(552*i/(Math.max(1,values.length-1))))+','+(144-113*(v-low)/Math.max(high-low,1))).join(' ');
  const svg=values.length>1?'<svg class="chart" viewBox="0 0 600 170" role="img" aria-label="'+esc(labels)+'"><path d="M24 20v128h552" fill="none" stroke="#687e6a"/><polyline points="'+coordinates+'"/></svg>':'';
  return (values.length?'<h3>Evolución del peso</h3>'+svg:'')+records(rows,row=>'<article><strong>'+esc(row.recorded_on)+'</strong><p>'+
    esc([row.weight!==null?row.weight+' kg':'',row.waist!==null?row.waist+' cm':'',row.adherence!==null?row.adherence+'% cumplido':''].filter(Boolean).join(' · '))+
    '</p>'+esc(row.notes)+'</article>','Todavía no hay controles registrados.');
}
function notices(rows){
  return records(rows,row=>'<article><strong>'+esc(row.message)+'</strong><p class="muted">'+esc(when(row.created_at))+'</p>'+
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
  return rows.filter(row=>row.status==='pending' && ['checkin','measurement'].includes(row.kind) &&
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
function calendar(rows, student, coach) {
  return records(rows,row=>'<article><strong>'+esc(row.title)+'</strong><p>'+
    esc(when(row.scheduled_at)+' · '+eventTypes[row.kind]+' · '+eventStates[row.status])+(row.reminder?' · Recordatorio':'')+'</p>'+
    (row.notes?'<p>'+esc(row.notes)+'</p>':'')+
    (coach&&row.status==='pending'?'<div class="actions">'+button('Marcar realizada','event-done',row.id)+button('Cancelar actividad','event-cancel',row.id)+
      (student?.phone?link('Próximo control por WhatsApp',whatsapp(student.phone,'Hola. Te recuerdo tu próxima actividad de FEDE FIT para el '+when(row.scheduled_at)+'. Consultá tu espacio privado: '+routes.student.href)):'')+'</div>':'')+
    '</article>','Todavía no hay actividades.');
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
  const file=form.elements.image.files[0];
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file?.type];
  if(!ext || file.size>5242880) throw new Error('Elegí un JPG, PNG o WebP de hasta 5 MB.');
  const bitmap=await createImageBitmap(file);
  try{
    const scale=Math.min(1,1500/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    const photo=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('No se pudo procesar la foto.')),'image/jpeg',.86));
    await run(photoBucket().upload(student.id+'/'+crypto.randomUUID()+'.jpg',photo,{contentType:'image/jpeg'}));
  }finally{bitmap.close();}
}
function profileForm(student){
  return wrap('profile','<div class="grid">'+field('name','Nombre','text','required maxlength="100" value="'+esc(student.name)+'"')+
    field('phone','WhatsApp','tel','maxlength="32" value="'+esc(student.phone)+'"')+
    label('Modelo visual','<select name="model">'+option('masculino','Masculino',student.model)+option('femenino','Femenino',student.model)+'</select>')+
    label('Estado','<select name="state">'+['evaluation','active','paused','archived'].map(value=>option(value,stateLabel[value],student.status)).join('')+'</select>')+'</div>'+
    '<label><input type="checkbox" name="allow" '+(student.allow_checkins?'checked':'')+'> Permitir que el alumno registre controles</label>'+
    '<label><input type="checkbox" name="photos" '+(student.photo_consent?'checked':'')+'> Registré el consentimiento para fotos privadas de progreso</label>','Guardar expediente');
}
const eventForm=()=>wrap('schedule','<div class="grid">'+field('title','Actividad','text','required maxlength="140"')+
  label('Tipo','<select name="kind">'+Object.entries(eventTypes).map(([k,v])=>option(k,v)).join('')+'</select>')+
  field('when','Fecha y hora de Buenos Aires','datetime-local','required')+
  label('Recurrencia','<select name="pattern">'+[['once','Una vez'],['weekly','Semanal'],['fortnightly','Quincenal'],['monthly','Mensual']].map(([k,v])=>option(k,v)).join('')+'</select>')+
  field('count','Cantidad de fechas','number','min="1" max="24" value="1" required')+'</div>'+
  '<label><input type="checkbox" name="reminder"> Mostrar como recordatorio interno</label>'+area('notes','Observaciones'),'Agendar');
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

function studentAgenda(rows,selected,mode){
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
  return controls+navigation+calendar(visible,null,false);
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
  let selected=null,month=dateKey().slice(0,7),agendaDate='',studentStatus='',cleanup=()=>{};
  let model, revision=0,lastInvitation;
  const tabs={home:'Resumen',inbox:'Solicitudes',students:'Alumnos',training:'Entrenamiento',nutrition:'Alimentación',
    supplements:'Suplementación',calendar:'Calendario',progress:'Seguimiento',templates:'Plantillas',notifications:'Notificaciones',backup:'Datos y respaldos'};
  const menu=[
    ['Alumnos y actividad',['home','inbox','students','calendar','progress']],
    ['Planificación',['training','nutrition','supplements','templates']],
    ['Gestión',['notifications','backup']]
  ];
  async function refresh(){
    const [students,inbox,remotePlans,remoteEvents,notifications]=await Promise.all([
      run(db.from('fit_students').select('*').eq('coach_id',user.id).order('name')),
      run(db.rpc('fit_invite_inbox')),run(db.from('fit_plans').select('*').eq('coach_id',user.id).order('created_at',{ascending:false})),
      run(db.from('fit_events').select('*').order('scheduled_at').limit(200)),notificationsQuery(user)
    ]);
    if(!selected || !students.some(x=>x.id===selected)) selected=students.find(x=>x.status!=='archived')?.id;
    model={students,inbox,remotePlans,remoteEvents,notifications,student:students.find(x=>x.id===selected)};
  }
  const content=()=>host.querySelector('#workspace');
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
    cleanup();cleanup=()=>{};
    bindView();
    const {student,students,inbox,remotePlans,remoteEvents,notifications}=model;
    let body;
    if(tab==='home'){
      const upcoming=remoteEvents.filter(event=>event.status==='pending'&&new Date(event.scheduled_at)>new Date());
      body=pane('Resumen','<div class="stats">'+[[students.filter(s=>s.status==='active').length,'Alumnos activos'],[inbox.filter(s=>s.state==='received').length,'Solicitudes nuevas'],[upcoming.length,'Próximas actividades'],[currentPlans(remotePlans).length,'Planes vigentes']].map(([value,label])=>
        '<article><strong>'+value+'</strong>'+label+'</article>').join('')+'</div>')+
        pane('Planes próximos a vencer',endingItems(plansEnding(remotePlans),id=>students.find(row=>row.id===id)?.name))+
        pane('Próximos controles',calendar(upcomingChecks(remoteEvents),null,false))+
        pane('Próximas actividades',calendar(upcoming.slice(0,6),null,false));
    }else if(tab==='inbox'){
      body=pane('Nueva invitación','<p class="muted">Para un alumno que ya tiene expediente, generá la invitación desde Alumnos.</p>'+
        invitationForm()+'<div id="invitationResult">'+invitationResult()+'</div>')+
        pane('Solicitudes',records(inbox,row=>'<article><h3>'+esc(row.email)+'</h3><p>'+esc(stateLabel[row.state] || 'Invitación preparada')+
        ' · '+esc(when(row.expires_at))+'</p>'+(row.student_name?'<p>Expediente de '+esc(row.student_name)+'</p>':'')+
        (row.answers?'<details><summary>Ver cuestionario</summary>'+initialResponses(row.answers)+'</details>':'')+
        '<div class="actions">'+(row.state==='received'?button(row.student_id?'Aceptar y activar portal':'Aceptar y crear expediente','accept',row.id,'primary')+
        (row.phone?link('Confirmar recepción por WhatsApp',whatsapp(row.phone,'Hola. Recibí tu cuestionario de FEDE FIT. Voy a revisarlo.')):''):
        ['created','sent'].includes(row.state)?button('Revocar enlace','revoke',row.id):'')+'</div></article>','Todavía no hay invitaciones.'));
    }else if(tab==='students'){
      const [detail,assigned]=student?await Promise.all([readStudent(student.id),readAssigned(student.id)]):[];
      body=pane('Nuevo expediente manual','<p>Creá un expediente para preparar y compartir planes en PDF. Podés activar el portal más adelante.</p>'+
        wrap('manual-student','<div class="grid">'+field('name','Nombre y apellido','text','required maxlength="100"')+
          field('email','Correo (opcional)','email','maxlength="254"')+field('phone','WhatsApp (opcional)','tel','maxlength="32"')+
          modelPicker()+'</div>','Crear expediente'))+
      '<div class="coach-columns">'+pane('Lista de alumnos',label('Filtrar por estado','<select id="studentStatus">'+
        option('','Todos',studentStatus)+['active','paused','evaluation','archived'].map(key=>option(key,key==='paused'?'Pausados (inactivos)':stateLabel[key],studentStatus)).join('')+'</select>')+
        records(students.filter(row=>!studentStatus || row.status===studentStatus),row=>'<article><strong>'+esc(row.name)+'</strong><p>'+esc(stateLabel[row.status])+
        ' · '+(row.user_id?'Portal vinculado':'Expediente manual')+'</p>'+button('Abrir expediente','student',row.id)+'</article>','Creá un expediente manual o aceptá una solicitud.'))+
      (student?pane('Expediente de '+student.name,'<p>'+esc(student.email || 'Sin correo registrado')+'</p>'+
        button('Preparar entrega completa en PDF','delivery','','primary')+profileForm(student)+
        (!student.user_id&&student.status!=='archived'?'<section class="portal-invitation"><h3>Activar su portal privado</h3><p>Al aceptar el cuestionario se vincula la cuenta a este expediente.</p>'+
          invitationForm(student)+'<div id="invitationResult">'+invitationResult(student.id)+'</div></section>':'')+
        coachQuestionnaires(student,detail.questions,assigned)+
        '<h3>Notas privadas del entrenador</h3>'+records(detail.notes,row=>'<p>'+esc(row.body)+'</p>','Sin notas.')+
        wrap('note',area('body','Nueva nota'),'Guardar nota')):'')+'</div>';
    }else if(titleByKind[tab]){
      const plans=student?remotePlans.filter(row=>row.student_id===student.id && row.kind===tab):[];
      body=pane(titleByKind[tab],button('Crear plan','new-plan',tab,'primary')+
        (student&&!student.user_id?'<p class="muted">Este expediente aún no tiene portal. Podés descargar y compartir planes en PDF. Para reservar un plan para uso interno, guardalo como borrador.</p>':'')+
        planRecords(plans,'coach',student));
    }else if(tab==='templates'){
      body=pane('Plantillas','<div class="actions">'+Object.entries(titleByKind).map(([key,title])=>button('Nueva plantilla · '+title,'new-template',key)).join('')+'</div>'+
        planRecords(remotePlans.filter(row=>row.status==='template'),'coach',student));
    }else if(tab==='calendar'||tab==='progress'){
      if(!student){body=pane(tabs[tab],empty('Seleccioná un expediente.'));}
      else {
        const detail=await readStudent(student.id);
        body=tab==='calendar'?pane('Calendario',agendaCalendar(detail.events,month)+calendar(detail.events.filter(row=>agendaDate?dateKey(new Date(row.scheduled_at))===agendaDate:dateKey(new Date(row.scheduled_at)).startsWith(month)),student,true)+eventForm()):
          pane('Seguimiento de '+student.name,checkinForm()+stats(detail.checkins))+photosSection(student,await getPhotos(student),student.status==='active');
      }
    }else if(tab==='notifications'){
      body=pane('Notificaciones',notices(notifications));
    }else{
      body=pane('Datos y respaldos','<p>Descargá un respaldo privado de tu espacio. Incluye expedientes, registros y fotos privadas vigentes. Guardalo en un lugar seguro.</p>'+
        button('Descargar respaldo','backup','','primary')+'<h3>Datos del editor anterior</h3><p>Elegí qué expediente importar. El original se conserva en el navegador y los planes importados quedan como borradores.</p><div id="migration"></div>'+
        '<details class="legacy-tools"><summary>Herramientas del editor anterior</summary><p>Abrí la copia local para recuperar un respaldo, una rutina o una foto que guardaste antes de usar el panel privado.</p>'+
        link('Abrir editor local',new URL('?modo-local=1&rutina=1',home).href)+'</details>');
    }
    if(drawing!==revision)return;
    content().innerHTML=body;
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
    if(event.target.id==='studentStatus'){
      studentStatus=event.target.value;
      draw().catch(error=>feedback(error.message,true));
      return;
    }
    if(event.target.id!=='studentPicker')return;
    selected=event.target.value;
    model.student=model.students.find(row=>row.id===selected);
    draw().catch(error=>feedback(error.message,true));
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
        if(id==='notifications')model.notifications=await notificationsQuery(user);
        await draw();
        if(matchMedia('(max-width: 850px)').matches)host.querySelector('#coachSection').scrollIntoView();
        else window.scrollTo(0,0);
        return;
      }
      if(action==='student'){selected=id;model.student=model.students.find(row=>row.id===id);await draw();return;}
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
        selected=await run(db.rpc('fit_accept_invite',{p_id:id}));lastInvitation=null;tab='students';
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
      if(action==='event-done'||action==='event-cancel'){
        await run(db.from('fit_events').update({status:action==='event-done'?'done':'cancelled'}).eq('id',id));await update();return;
      }
      if(action.startsWith('month-')||action==='agenda-day'){
        if(action==='agenda-day')agendaDate=id;
        else{const next=new Date(month+'-01T12:00:00Z');next.setUTCMonth(next.getUTCMonth()+(action==='month-next'?1:-1));month=next.toISOString().slice(0,7);agendaDate='';}
        await draw();return;
      }
      if(action.startsWith('photo')){if(await photoAction(student,action,id,target))await update('Foto eliminada.');return;}
      if(action==='new-plan'||action==='new-template'){
        revision++;
        cleanup();cleanup=editPlan(content(),{kind:id,student_id:action==='new-plan'?student?.id:null},
          model.students,update,feedback)||(()=>{});return;
      }
      const plan=remotePlans.find(row=>row.id===id);
      if(!plan)return;
      if(action==='plan-view'){revision++;cleanup();content().dataset.plan=id;content().innerHTML=planView(plan,remotePlans,model.students.find(row=>row.id===plan.student_id),true);return;}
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
      if(kind==='assign-questionnaire'){
        if(student?.id!==form.dataset.student)throw new Error('Volvé a abrir el expediente antes de asignar.');
        await assignQuestionnaire(form);
        await update('Cuestionario asignado en el portal.');return;
      }
      if(kind==='delivery'){
        if(!student)throw new Error('Seleccioná un expediente.');
        const selection=Object.keys(titleByKind).map(key=>model.remotePlans.find(row=>row.id===data[key] &&
          row.kind===key && row.student_id===student.id && ['draft','assigned'].includes(row.status))).filter(Boolean);
        const instructions=data.instructions.trim();
        if(!selection.length&&!instructions)throw new Error('Elegí por lo menos un documento o escribí indicaciones generales.');
        await printDelivery(student,selection,instructions);return;
      }
      if(kind==='manual-student'){
        selected=await run(db.rpc('fit_create_manual_student',{p_name:data.name,p_email:data.email,p_phone:data.phone,p_model:data.model}));
        await update('Expediente manual creado.');return;
      }
      if(kind==='invite'||kind==='invite-existing'){
        const existing=kind==='invite-existing';
        const args={p_email:data.email,p_days:Number(data.days)};
        const token=await run(existing?db.rpc('fit_invite_student',{...args,p_student:student.id}):
          db.rpc('fit_create_invite',{...args,p_phone:data.phone}));
        const address=new URL(routes.invite);address.hash='invitacion='+token;
        lastInvitation={studentId:existing?student.id:null,phone:existing?student.phone:data.phone,address:address.href,token};
        await update('Invitación individual generada.');
        return;
      }
      if(kind==='profile')await run(db.from('fit_students').update({name:data.name,phone:data.phone,model:data.model,status:data.state,allow_checkins:data.allow==='on',photo_consent:data.photos==='on'}).eq('id',student.id));
      if(kind==='note')await run(db.from('fit_notes').insert({student_id:student.id,body:data.body}));
      if(kind==='checkin')await registerCheckin(student,data);
      if(kind==='photo')await uploadPhoto(student,form);
      if(kind==='schedule')await run(db.rpc('fit_schedule',{p_student:student.id,p_title:data.title,p_kind:data.kind,p_when:data.when,p_pattern:data.pattern,p_count:Number(data.count),p_reminder:data.reminder==='on',p_notes:data.notes}));
      await update('Cambios guardados.');
    }catch(error){feedback(error.message,true);}finally{button.disabled=false;}
  }
  await refresh();mount();await draw();
  host.addEventListener('click',click);host.addEventListener('submit',submitData);host.addEventListener('change',change);
  return ()=>{cleanup();host.removeEventListener('click',click);host.removeEventListener('submit',submitData);host.removeEventListener('change',change);};
}

export async function studentScreen(host,user,feedback){
  let tab='home',student,detail,notifications,contact,photos=[],assigned=[],openPlan,agendaDate=dateKey(),agendaMode='month';
  const tabs={home:'Hoy',training:'Entrenamiento',nutrition:'Alimentación',supplements:'Suplementación',calendar:'Calendario',progress:'Evolución',questionnaires:'Cuestionarios',notifications:'Avisos'};
  async function read(){
    student=await run(db.from('fit_students').select('*').eq('user_id',user.id).maybeSingle());
    if(!student)return;
    [detail,notifications,contact,photos,assigned]=await Promise.all([
      readStudent(student.id),notificationsQuery(user),run(db.rpc('fit_coach_contact')),getPhotos(student),readAssigned(student.id)
    ]);
  }
  function render(){
    if(!student){
      host.innerHTML=pane('Mi espacio','<p>Tu cuenta todavía no está vinculada a un expediente. Si recibiste una invitación, abrí ese enlace para completar el cuestionario.</p>');return;
    }
    const unread=notifications.filter(row=>!row.read_at).length;
    const checks=upcomingChecks(detail.events);
    const ending=plansEnding(detail.plans);
    const noticeCount=unread+checks.length+ending.length;
    host.innerHTML='<section class="panel"><h1>'+esc(student.name)+'</h1><p>'+esc(stateLabel[student.status])+'</p>'+
      (contact?.whatsapp?link('Contactar a mi entrenador',whatsapp(contact.whatsapp,'Hola, te contacto desde mi espacio privado de FEDE FIT.')):'')+
      '<nav aria-label="Mi espacio">'+Object.entries(tabs).map(([key,text])=>'<button type="button" data-action="nav" data-id="'+key+'"'+
      (tab===key?' aria-current="page"':'')+'>'+text+(key==='notifications'&&noticeCount?
        '<span class="notice-count" aria-label="'+noticeCount+' avisos pendientes">'+noticeCount+'</span>':'')+'</button>').join('')+'</nav></section><div id="studentWorkspace"></div>';
    const available=currentPlans(detail.plans);
    const entry=detail.plans.find(row=>row.id===openPlan);
    let body;
    if(entry){body=button('Volver','back')+planView(entry,detail.plans,student,false);}
    else if(tab==='home'){
      const upcoming=detail.events.filter(row=>row.status==='pending' && new Date(row.scheduled_at)>new Date()).slice(0,4);
      const goal=detail.questions.find(row=>row.answers?.goals?.goal)?.answers.goals.goal;
      body=(goal?pane('Objetivo de entrenamiento','<p>'+esc(goal)+'</p>'):'')+
        pane('Planes vigentes',planRecords(available,'student'))+pane('Próximas actividades',calendar(upcoming,null,false));
    }else if(titleByKind[tab]){
      body=pane(titleByKind[tab],'<h3>Vigentes</h3>'+planRecords(available.filter(row=>row.kind===tab),'student')+
        '<h3>Historial</h3>'+records(detail.plans.filter(row=>row.kind===tab),row=>'<article>'+esc(row.title+' · v'+row.revision)+' '+button('Abrir','plan-view',row.id)+'</article>','Sin versiones anteriores.'));
    }else if(tab==='calendar'){
      body=pane('Calendario',studentAgenda(detail.events,agendaDate,agendaMode));
    }else if(tab==='questionnaires'){
      body=pane('Cuestionarios',studentQuestionnaires(detail.questions,assigned));
    }else if(tab==='progress'){
      const enabled=student.allow_checkins && student.status==='active';
      body=pane('Controles y evolución',(enabled?checkinForm():empty('El registro de controles se habilita desde tu expediente.'))+stats(detail.checkins))+
        photosSection(student,photos,enabled);
    }else{
      body=pane('Notificaciones',notices(notifications))+
        (checks.length?pane('Próximos controles',calendar(checks,null,false)):'')+
        (ending.length?pane('Planes próximos a vencer',endingItems(ending)):'');
    }
    host.querySelector('#studentWorkspace').innerHTML=body;
  }
  async function click(event){
    const target=event.target.closest('button');
    if(!target||!student)return;
    const {action,id}=target.dataset;
    try{
      if(target.dataset.trainingPdf!==undefined && openPlan){
        const row=detail.plans.find(plan=>plan.id===openPlan);
        printTraining(row,target.dataset.trainingPdf);return;
      }
      if(action==='nav'){tab=id;openPlan=null;await read();render();return;}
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
      if(kind==='submit-questionnaire'){
        await submitQuestionnaire(event.target);
        await read();render();feedback('Cuestionario enviado.');return;
      }
      if(kind==='checkin')await registerCheckin(student,formValues(event.target));
      if(kind==='photo')await uploadPhoto(student,event.target);
      await read();render();feedback('Registro guardado.');
    }catch(error){feedback(error.message,true);}finally{event.submitter.disabled=false;}
  }
  await read();render();
  host.addEventListener('click',click);host.addEventListener('submit',submitData);
  return ()=>{host.removeEventListener('click',click);host.removeEventListener('submit',submitData);};
}
