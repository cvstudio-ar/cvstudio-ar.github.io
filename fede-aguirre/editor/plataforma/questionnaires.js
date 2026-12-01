import {db,esc,run,when} from './api.js';
import {questionLabels} from './onboarding.js';

const maxQuestions=16;
const kinds={initial:'Inicial',followup:'Seguimiento',custom:'Personalizado'};
const titles={initial:'Cuestionario inicial',followup:'Cuestionario de seguimiento',custom:''};
const presets={
  initial:['age','goal','experience','availability','height','weight','waist','limitations','food','sleep','supplements'].map(key=>questionLabels[key]),
  followup:[
    '¿Cómo te fue con la planificación desde el último control?',
    '¿Qué ejercicios pudiste completar y cuáles te costaron?',
    '¿Cambió tu disponibilidad, tu descanso o algo que debamos tener en cuenta?',
    '¿Qué te gustaría ajustar para la próxima etapa?'
  ],
  custom:['']
};
const dateLine=(label,date)=>date?'<span>'+esc(label)+' '+esc(when(date))+'</span>':'';
const statusLabel=row=>row.reviewed_at?'Revisado':row.submitted_at?'Completado':'Pendiente';
const responseList=items=>'<dl class="questionnaire-responses">'+items.map(([label,value])=>
  '<dt>'+esc(label)+'</dt><dd>'+esc(String(value??'').trim()||'Sin respuesta')+'</dd>').join('')+'</dl>';

export function initialResponses(answers){
  const entries=Object.entries(answers || {}).flatMap(([key,value])=>value&&typeof value==='object'&&!Array.isArray(value)?
    Object.entries(value):[[key,value]]);
  return responseList(entries.filter(([,value])=>['string','number','boolean'].includes(typeof value)&&String(value).trim())
    .map(([key,value])=>[questionLabels[key] || key,value]));
}

export async function readAssigned(studentId){
  const rows=[];
  for(let offset=0;;offset+=250){
    const page=await run(db.from('fit_assigned_questionnaires').select('*').eq('student_id',studentId)
      .order('assigned_at',{ascending:false}).order('id').range(offset,offset+249));
    rows.push(...page);
    if(page.length<250)return rows;
  }
}

function questionField(text='',required=false){
  return '<div class="questionnaire-prompt"><label><span>Pregunta</span><input name="prompt" required maxlength="240" value="'+esc(text)+'"></label>'+
    '<label class="questionnaire-check"><input type="checkbox" name="required"'+(required?' checked':'')+'> Obligatoria</label>'+
    '<button type="button" data-action="question-remove">Quitar pregunta</button></div>';
}
function assignmentForm(student){
  return '<details class="questionnaire-card"><summary>Crear y asignar cuestionario</summary>'+
    '<form data-form="assign-questionnaire" data-student="'+esc(student.id)+'" data-request="'+crypto.randomUUID()+'">'+
    '<div class="grid"><label><span>Tipo de cuestionario</span><select name="kind">'+Object.entries(kinds)
      .map(([id,label])=>'<option value="'+id+'"'+(id==='custom'?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
    '<label><span>Título</span><input name="title" maxlength="120" required></label></div>'+
    '<div data-prompts>'+questionField('',true)+'</div><div class="actions">'+
    '<button type="button" data-action="question-add">Agregar pregunta</button>'+
    '<button type="submit" class="primary">Asignar cuestionario</button></div></form></details>';
}
function setPromptControls(form){
  const questions=form.querySelectorAll('.questionnaire-prompt');
  form.querySelector('[data-action=question-add]').disabled=questions.length>=maxQuestions;
  for(const row of questions)row.querySelector('button').disabled=questions.length===1;
}
export function changeQuestionForm(form,action,target){
  const rows=form.querySelector('[data-prompts]');
  if(action==='kind'){
    const kind=form.elements.kind.value;
    form.elements.title.value=titles[kind];
    rows.innerHTML=presets[kind].map(text=>questionField(text,kind==='custom')).join('');
  }else if(action==='question-add'&&rows.children.length<maxQuestions){
    rows.insertAdjacentHTML('beforeend',questionField('',true));
    rows.lastElementChild.querySelector('input').focus();
  }else if(action==='question-remove'&&rows.children.length>1){
    target.closest('.questionnaire-prompt').remove();
  }
  setPromptControls(form);
}
export function assignQuestionnaire(form){
  return run(db.rpc('fit_assign_questionnaire',{
    p_id:form.dataset.request,p_student:form.dataset.student,p_kind:form.elements.kind.value,p_title:form.elements.title.value,
    p_prompts:[...form.querySelectorAll('.questionnaire-prompt')].map(row=>({
      label:row.querySelector('[name=prompt]').value.trim(),required:row.querySelector('[name=required]').checked
    }))
  }));
}
export function submitQuestionnaire(form){
  return run(db.rpc('fit_submit_questionnaire',{
    p_id:form.dataset.questionnaire,p_consent:form.elements.consent.checked,
    p_answers:[...form.querySelectorAll('textarea')].map(input=>input.value.trim())
  }));
}

function completedCard(row,coach){
  const initial=row.registration;
  const responses=initial?initialResponses(row.answers):
    responseList(row.prompts.map(({label},i)=>[label,row.answers[i]]));
  return '<details class="questionnaire-card"><summary>'+esc(row.title)+' · '+statusLabel(row)+'</summary>'+
    '<p class="questionnaire-dates">'+dateLine('Asignado:',row.assigned_at)+dateLine('Enviado:',row.submitted_at)+
    dateLine('Revisado:',row.reviewed_at)+'</p>'+responses+
    (coach&&!row.reviewed_at?'<button type="button" data-action="'+(initial?'review-initial':'review-questionnaire')+
      '" data-id="'+esc(row.id)+'">Marcar como revisado</button>':'')+'</details>';
}
function history(initial,assigned,coach){
  const rows=initial.map(row=>({...row,registration:true,title:'Cuestionario inicial del registro',submitted_at:row.received_at}))
    .concat(assigned.filter(row=>row.submitted_at)).sort((a,b)=>Date.parse(b.submitted_at)-Date.parse(a.submitted_at));
  return '<h3>Historial de cuestionarios</h3>'+
    (rows.map(row=>completedCard(row,coach)).join('')||'<p class="muted">Todavía no hay respuestas enviadas.</p>');
}
export function coachQuestionnaires(student,initial,assigned){
  const eligible=student.user_id&&['active','paused'].includes(student.status);
  const pending=assigned.filter(row=>!row.submitted_at).map(row=>'<details class="questionnaire-card"><summary>'+
    esc(row.title)+' · Pendiente</summary><p class="questionnaire-dates">'+dateLine('Asignado:',row.assigned_at)+
    '</p><ol>'+row.prompts.map(({label})=>'<li>'+esc(label)+'</li>').join('')+'</ol></details>').join('');
  return '<section class="questionnaire-section"><h3>Cuestionarios del alumno</h3>'+
    (eligible?assignmentForm(student):'<p class="muted">La asignación interna está disponible cuando el expediente tiene un portal vinculado y habilitado.</p>')+
    '<h3>Pendientes</h3>'+(pending||'<p class="muted">No hay cuestionarios pendientes.</p>')+history(initial,assigned,true)+'</section>';
}
export function studentQuestionnaires(initial,assigned){
  const pending=assigned.filter(row=>!row.submitted_at).map(row=>'<details class="questionnaire-card"><summary>'+
    esc(row.title)+' · Pendiente</summary><p class="questionnaire-dates">'+dateLine('Asignado:',row.assigned_at)+'</p>'+
    '<form data-form="submit-questionnaire" data-questionnaire="'+esc(row.id)+'">'+row.prompts.map(({label,required})=>
      '<label><span>'+esc(label)+(required?' (obligatoria)':' (opcional)')+'</span><textarea maxlength="1400"'+
      (required?' required':'')+'></textarea></label>').join('')+
    '<label class="questionnaire-check"><input name="consent" type="checkbox" required> Acepto compartir estas respuestas con mi entrenador para el seguimiento.</label>'+
    '<button type="submit" class="primary">Enviar cuestionario</button></form></details>').join('');
  return '<h3>Pendientes</h3>'+(pending||'<p class="muted">No tenés cuestionarios pendientes.</p>')+history(initial,assigned,false);
}
