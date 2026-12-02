import {db,run,esc,dateKey,home,titleByKind} from './api.js';
import {foodGroupOptions,mealIcon,nutritionPreview,supplementIcon,supplementsPreview} from './nutricion.js';
import './routine-blocks.js?v=estabilidad1';
import './preview-controls.js?v=1';

const weekdays=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];

export function newest(rows) {
  const bySeries=new Map();
  for (const row of rows) if (row.revision>(bySeries.get(row.series_id)?.revision || 0)) bySeries.set(row.series_id,row);
  return [...bySeries.values()];
}
export function currentPlans(rows) {
  const today=dateKey();
  return newest(rows.filter(row=>row.starts_on<=today&&row.status!=='draft'))
    .filter(row=>row.status==='assigned' && (!row.ends_on || row.ends_on>=today));
}
export async function savePlan(plan, payload, mode, newSeries=false) {
  return run(db.rpc('fit_save_plan',{
    p_series:newSeries?null:plan.series_id || null,p_previous:newSeries?0:plan.revision || 0,
    p_student:mode==='template'?null:plan.student_id || null,p_kind:plan.kind,p_title:plan.title,
    p_start:plan.starts_on,p_end:plan.ends_on || null,p_mode:mode,p_data:payload
  }));
}

function input(name,label,value='',extra='') {
  return '<label><span>'+esc(label)+'</span><input name="'+name+'" value="'+esc(value)+'" '+extra+'></label>';
}
function area(name,label,value='') {
  return '<label><span>'+esc(label)+'</span><textarea name="'+name+'" maxlength="2000">'+esc(value)+'</textarea></label>';
}
const emptyMeal=()=>({name:'',time:'',foods:[{}],notes:''});
const foodFields=food=>'<div class="grid food">'+input('food','Alimento',food.food,'maxlength="160"')+
  input('quantity','Cantidad',food.quantity,'maxlength="32"')+input('unit','Unidad',food.unit,'maxlength="32" list="nutritionUnits"')+
  '<label><span>Grupo alimenticio</span><select name="group">'+foodGroupOptions(food.group)+'</select></label>'+
  input('alternative','Alternativa o sustitución',food.alternative,'maxlength="200"')+
  '<button type="button" data-edit="remove-food">Quitar alimento</button></div>';
function mealFields(meal) {
  return '<fieldset class="meal"><legend><span class="meal-legend-icon">'+mealIcon(meal.name)+'</span>Comida</legend><div class="grid">'+input('meal','Momento de comida',meal.name,'maxlength="100" required')+
    input('time','Horario',meal.time,'type="time"')+'</div><div class="foods">'+(meal.foods || []).map(foodFields).join('')+'</div>'+
    '<button type="button" data-edit="add-food">Agregar alimento</button>'+area('notes','Preparación y observaciones',meal.notes)+
    '<div class="actions"><button type="button" data-edit="move-meal-up">Subir comida</button><button type="button" data-edit="move-meal-down">Bajar comida</button>'+
    '<button type="button" data-edit="copy-meal">Duplicar comida</button><button type="button" data-edit="remove-meal">Quitar comida</button></div></fieldset>';
}
function supplementFields(item={}) {
  return '<fieldset class="supplement"><legend>'+supplementIcon()+'Suplemento indicado</legend><div class="grid">'+input('name','Suplemento',item.name,'required maxlength="120"')+
    input('amount','Cantidad indicada',item.amount,'maxlength="100"')+input('unit','Unidad',item.unit,'maxlength="32"')+input('time','Horario',item.time,'type="time"')+
    input('moment','Momento de consumo',item.moment,'maxlength="100"')+
    input('frequency','Frecuencia',item.frequency,'maxlength="80"')+input('duration','Duración',item.duration,'maxlength="80"')+
    '<label><span>Estado</span><select name="state"><option value="active"'+(item.state!=='paused'?' selected':'')+'>Activo</option><option value="paused"'+(item.state==='paused'?' selected':'')+'>Suspendido</option></select></label></div>'+
    area('notes','Observaciones',item.notes)+'<button type="button" data-edit="remove-supplement">Quitar suplemento</button></fieldset>';
}
function fields(element,names) {
  return Object.fromEntries(names.map(name=>[name,element.querySelector('[name="'+name+'"]')?.value || '']));
}
function readMeals(day) {
  return [...day.querySelectorAll('.meal')].map(meal=>{
    const values=fields(meal,['meal','time','notes']);
    return {name:values.meal,time:values.time,notes:values.notes, foods:[...meal.querySelectorAll('.food')]
      .map(food=>fields(food,['food','quantity','unit','group','alternative'])).filter(food=>food.food)};
  });
}
export function editPlan(host, initial, students, done, feedback) {
  const plan={...initial},payload=structuredClone(plan.payload || {});
  if (plan.series_id && plan.status==='template') plan.student_id=null;
  if (!plan.kind || !titleByKind[plan.kind]) return;
  const authStudent=students.find(s=>s.id===plan.student_id);
  let days=payload.days || [], frame, activeDay=0, removeListener=()=>{};
  const training=plan.kind==='training';
  const actions='<div class="actions plan-save">'+
    '<button type="submit" value="draft">'+(window.fitIcon?.('save') || '')+'Guardar borrador</button><button type="submit" value="assigned" class="primary">'+(window.fitIcon?.('send') || '')+'Guardar y asignar</button>'+
    '<button type="button" data-edit="export-preview">'+(window.fitIcon?.('download') || '')+'Descargar PDF A4</button>'+
    '<button type="button" data-edit="cancel">Volver</button></div>';
  const dayTools='<section class="training-days" aria-labelledby="routineDaysTitle"><h3 id="routineDaysTitle">Días del plan</h3><div id="trainingDays"></div></section>';
  const studio=training?'<div id="planFields" class="studio-frame"></div>':
    '<div class="plan-workbench"><div id="planFields" class="studio-scroll studio-fields" role="region" aria-label="Edición del plan" tabindex="0"></div>'+
    '<section class="studio-preview" aria-label="Vista previa"><div class="studio-preview-title">Vista previa</div>'+globalThis.FitPreviewControls.controls+
    '<div class="studio-scroll preview-scroll" role="region" aria-label="Documento del plan" tabindex="0"><div id="planPreview"></div></div></section></div>';
  host.innerHTML='<section class="panel plan-editor'+(training?' plan-editor-training':'')+'"><h2>'+esc(training?'Creador de rutinas':titleByKind[plan.kind])+'</h2><form id="planForm"><div class="grid plan-metadata">'+
    input('title','Título',plan.title,'required maxlength="140"')+
    input('start','Desde',plan.starts_on || dateKey(),'type="date" required')+
    input('end','Hasta',plan.ends_on,'type="date"')+
    (plan.series_id?'<p><strong>Destino</strong><br>'+esc(authStudent?.name || 'Plantilla')+'</p>':
      '<label><span>Alumno o plantilla</span><select name="student"><option value="">Plantilla</option>'+
      students.filter(s=>s.status!=='archived').map(s=>'<option value="'+esc(s.id)+'"'+(s.id===plan.student_id?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label>')+
    '</div>'+(training?dayTools:'')+'<div class="plan-surface">'+actions+studio+'</div></form></section>';
  const form=host.querySelector('form'), editor=form.querySelector('#planFields'), preview=form.querySelector('#planPreview');
  const surface=form.querySelector('.plan-surface');
  function keepSurfaceVisible(){
    const bounds=surface.getBoundingClientRect();
    if(bounds.height<=innerHeight && (bounds.top<0 || bounds.bottom>innerHeight))
      surface.scrollIntoView({block:'nearest'});
  }
  let destination=plan.student_id || '';
  const post=(action,data)=>frame?.contentWindow.postMessage({scope:'fit-private-routine',action,data},location.origin);
  let ready=false, snapshot, working=false;
  const loadDay=()=>{ready=false;post('load',days[activeDay].routine);};
  const dayNav=()=>{
    form.querySelector('#trainingDays').innerHTML='<div class="actions day-select">'+days.map((day,i)=>'<button type="button" data-edit="goto-day" data-index="'+i+'"'+(i===activeDay?' aria-current="true"':'')+'>'+esc(day.label)+'</button>').join('')+'</div>'+
      '<div class="actions day-tools"><button type="button" data-edit="add-day">Agregar día</button><button type="button" data-edit="duplicate-day">Duplicar día</button>'+
      '<button type="button" data-edit="remove-day"'+(days.length===1?' disabled':'')+'>Quitar día</button></div>';
  };
  const newDay=()=>{
    const n=days.length+1;
    const student=students.find(row=>row.id===destination);
    return {label:'Día '+n,routine:{day:String(n),student:student?.name || '',modelSex:student?.model || 'masculino',items:[]}};
  };
  if (plan.kind==='training') {
    if(!days.length) days=[newDay()];
    editor.innerHTML='<iframe class="routine-frame" title="Editor privado de rutina" src="'+home.href+'?rutina-privada=integrada&v=estabilidad1"></iframe>';
    frame=editor.querySelector('iframe');
    const receive=event=>{
      if (event.origin!==location.origin || event.source!==frame.contentWindow || event.data?.scope!=='fit-private-routine') return;
      if(event.data.action==='ready')loadDay();
      if(event.data.action==='loaded')ready=true;
      if(event.data.action==='focus-workbench')keepSurfaceVisible();
      if(event.data.action==='snapshot' && snapshot) {
        days[activeDay].routine=event.data.data;
        snapshot();
      }
    };
    addEventListener('message',receive);
    removeListener=()=>removeEventListener('message',receive);
    dayNav();
  } else if(plan.kind==='nutrition') {
    editor.innerHTML=input('professional','Profesional habilitado que indicó el plan',payload.professional,'maxlength="160"')+
      input('registration','Matrícula o identificación profesional',payload.registration,'maxlength="100"')+
      '<p class="muted">Registrá indicaciones profesionales ya definidas.</p><div class="grid">'+area('instructions','Indicaciones generales',payload.instructions)+
      area('hydration','Hidratación',payload.hydration)+'</div><datalist id="nutritionUnits"><option value="g"><option value="ml"><option value="porciones"><option value="unidades"></datalist>'+weekdays.map((day,i)=>
      '<details class="nutrition-day" '+(i===0?'open':'')+'><summary>'+day+'</summary><div class="meals">'+
      (days[i]?.meals || []).map(mealFields).join('')+'</div><div class="actions"><button type="button" data-edit="add-meal">Agregar comida</button>'+
      '<label><span>Copiar este día a</span><select name="copyTo">'+weekdays.map((name,k)=>'<option value="'+k+'">'+name+'</option>').join('')+
      '</select></label><button type="button" data-edit="copy-nutrition-day">Copiar comidas</button></div></details>').join('');
    editor.addEventListener('input',event=>{
      if(event.target.name==='meal')event.target.closest('.meal').querySelector('.meal-legend-icon').innerHTML=mealIcon(event.target.value);
    });
  } else {
    editor.innerHTML=input('professional','Profesional o indicación registrada',payload.professional,'maxlength="160"')+
      '<div class="supplements">'+(payload.items || []).map(supplementFields).join('')+'</div><button type="button" data-edit="add-supplement">Agregar suplemento</button>';
  }
  const contentPayload=()=>plan.kind==='nutrition'?
    {...fields(editor,['professional','registration','instructions','hydration']),
      days:[...editor.querySelectorAll('.nutrition-day')].map((day,i)=>({day:weekdays[i],meals:readMeals(day)}))}:
    {...fields(editor,['professional']),
      items:[...editor.querySelectorAll('.supplement')].map(item=>fields(item,['name','amount','unit','time','moment','frequency','duration','state','notes']))};
  const capture=async ()=>{
    if(plan.kind==='training'){
      if(!ready) throw new Error('El editor de rutinas todavía está cargando.');
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>{snapshot=null;reject(new Error('El editor no devolvió la rutina.'));},3000);
        snapshot=()=>{clearTimeout(timeout);snapshot=null;resolve();};
        post('read');
      });
      return {days};
    }
    return contentPayload();
  };
  const draft=()=>({...plan,title:form.elements.title.value.trim(),starts_on:form.elements.start.value,
    ends_on:form.elements.end.value,student_id:form.elements.student?.value ?? plan.student_id});
  let drawPreview=()=>{};
  if(preview){
    const scroll=preview.parentElement;
    const disconnectZoom=globalThis.FitPreviewControls.connect(form.querySelector('.plan-workbench'),scroll,preview);
    let paint;
    drawPreview=()=>{
      if(paint!==undefined)return;
      paint=requestAnimationFrame(()=>{
        paint=undefined;
        const top=scroll.scrollTop;
        preview.innerHTML=planPreview({...draft(),payload:contentPayload()});
        scroll.scrollTop=top;
      });
    };
    form.addEventListener('input',drawPreview);
    form.addEventListener('change',drawPreview);
    surface.addEventListener('click',keepSurfaceVisible);
    surface.addEventListener('keydown',event=>{
      if(event.key==='Tab')requestAnimationFrame(keepSurfaceVisible);
    });
    removeListener=()=>{disconnectZoom();if(paint!==undefined)cancelAnimationFrame(paint);};
    drawPreview();
  }
  const dispose=()=>{removeListener();drawPreview=()=>{};};
  if(training && form.elements.student)form.elements.student.addEventListener('change',async event=>{
    const picker=event.target;
    if(working || !ready){picker.value=destination;return;}
    working=true;
    try{
      await capture();
      destination=picker.value;
      const target=students.find(row=>row.id===destination);
      for(const day of days){
        day.routine.student=target?.name || '';
        if(target?.model)day.routine.modelSex=target.model;
      }
      loadDay();
    }catch(error){picker.value=destination;feedback(error.message,true);}
    finally{working=false;}
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(working)return;
    working=true;
    const button=event.submitter;
    button.disabled=true;
    try{
      const next=draft(), data=await capture();
      const mode=next.student_id?button.value:'template';
      if (mode==='assigned' && plan.kind==='nutrition' && !String(data.professional || '').trim()) throw new Error('Registrá el profesional que indicó el plan alimentario.');
      if (mode==='assigned' && plan.kind==='training' && !data.days.every(day=>day.routine.items.length && day.routine.items.every(item=>item.sourceId)))
        throw new Error('Seleccioná un ejercicio del catálogo para cada ficha antes de asignar la rutina.');
      await savePlan(next,data,mode);
      dispose();
      await done(mode==='template'?'Plantilla guardada.':'Plan guardado.');
    } catch(error){feedback(error.message,true);} finally{working=false;button.disabled=false;}
  });
  form.addEventListener('click',async event=>{
    const button=event.target.closest('button[data-edit]');
    if(!button || working)return;
    working=true;
    const command=button.dataset.edit;
    const nearest=selector=>button.closest(selector);
    try{
      if(command==='cancel'){dispose();await done();return;}
      if(command==='export-preview'){
        const exportPlan={...draft(),payload:await capture()};
        if(training)printTraining(exportPlan,'all');
        else printPlan(exportPlan);
        return;
      }
      if(command.endsWith('-day') && plan.kind==='training'){
        await capture();
        if(command==='goto-day') activeDay=Number(button.dataset.index);
        if(command==='add-day'){if(days.length>=14)throw new Error('El plan admite hasta 14 días.');days.push(newDay());activeDay=days.length-1;}
        if(command==='duplicate-day'){if(days.length>=14)throw new Error('El plan admite hasta 14 días.');const day=newDay();day.routine={...structuredClone(days[activeDay].routine),day:day.routine.day};days.push(day);activeDay=days.length-1;}
        if(command==='remove-day'){if(days.length===1)return;days.splice(activeDay,1);activeDay=Math.min(activeDay,days.length-1);}
        dayNav();loadDay();return;
      }
      if(command==='add-meal') nearest('.nutrition-day').querySelector('.meals').insertAdjacentHTML('beforeend',mealFields(emptyMeal()));
      if(command==='remove-meal') nearest('.meal').remove();
      if(command==='move-meal-up'||command==='move-meal-down'){
        const meal=nearest('.meal');
        if(command==='move-meal-up')meal.previousElementSibling?.before(meal);
        else meal.nextElementSibling?.after(meal);
        button.focus();
      }
      if(command==='copy-meal'){
        const meal=nearest('.meal'), meals=readMeals(nearest('.nutrition-day'));
        const index=[...meal.parentElement.children].indexOf(meal);
        meal.insertAdjacentHTML('afterend',mealFields(meals[index]));
      }
      if(command==='copy-nutrition-day'){
        const source=nearest('.nutrition-day'), target=editor.querySelectorAll('.nutrition-day')[Number(source.querySelector('select').value)];
        if(target!==source){target.querySelector('.meals').insertAdjacentHTML('beforeend',readMeals(source).map(mealFields).join(''));target.open=true;}
      }
      if(command==='add-food') nearest('.meal').querySelector('.foods').insertAdjacentHTML('beforeend',foodFields({}));
      if(command==='remove-food') nearest('.food').remove();
      if(command==='add-supplement') editor.querySelector('.supplements').insertAdjacentHTML('beforeend',supplementFields());
      if(command==='remove-supplement') nearest('.supplement').remove();
    }catch(error){feedback(error.message,true);}finally{working=false;drawPreview();}
  });
  return dispose;
}
function trainingDay(day,index,includeImages){
  const {blocks,labels,details,blockDetails}=globalThis.FitRoutineBlocks;
  const model=day.routine.modelSex==='femenino'?'femenino':'masculino';
  const parameters=rows=>rows.length?'<dl class="training-parameters">'+rows.map(([key,value])=>
    '<div><dt>'+esc(key)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>':'';
  const exercise=({item,label},combined)=>{
    const file=window.FIT_CATALOG_IMAGES?.[item.sourceId]?.[model]?.file;
    const img=includeImages&&file?'<img loading="lazy" src="'+home.href+'exercise-assets/'+encodeURIComponent(file)+'" alt="'+esc(item.name)+'">':'';
    const note=String(item.technique??'').trim();
    const extra=combined?details(item):details(item).slice(3);
    const params=extra.filter(([,value])=>String(value??'').trim());
    return '<article>'+img+(combined?'<span class="training-order">'+esc(label)+'</span> ':'')+
      '<strong>'+esc(item.name)+'</strong>'+
      (combined?'':'<p>'+esc(item.series || '—')+' series · '+esc(item.reps || '—')+' rep. · '+esc(item.rest || '—')+' descanso</p>')+
      parameters(params)+
      (note?'<p class="training-technique"><b>Indicaciones técnicas</b><br>'+esc(note)+'</p>':'')+
      (item.observation?'<p class="training-technique"><b>Observaciones individuales</b><br>'+esc(item.observation)+'</p>':'')+'</article>';
  };
  const cards=blocks(day.routine).map(({settings,entries,number})=>{
    if(!settings)return exercise(entries[0],false);
    return '<section class="training-combination"><header><h4>'+number+' · '+esc(labels[settings.kind])+
      (settings.name?' · '+esc(settings.name):'')+'</h4>'+
      parameters(blockDetails(settings))+
      (settings.notes?'<p class="training-technique"><b>Observaciones generales</b><br>'+esc(settings.notes)+'</p>':'')+
      '</header><div class="training-grid">'+entries.map(entry=>exercise(entry,true)).join('')+'</div></section>';
  }).join('');
  return '<section><h3>'+esc(day.label)+'</h3><div class="training-grid">'+cards+
    '</div><button type="button" data-training-pdf="'+index+'">Descargar día en PDF A4</button></section>';
}
export function planPreview(plan, includeImages=false) {
  const data=plan.payload || {};
  let content='';
  if(plan.kind==='training'){
    const days=data.days || [];
    content=(days.length>1?'<div class="actions"><button class="primary" type="button" data-training-pdf="all">Descargar rutina completa en PDF A4</button></div>':'')+
      (includeImages&&days.length?
        '<section class="assigned-routine"><label><span>Día de entrenamiento</span><select data-training-day>'+
        days.map((day,i)=>'<option value="'+i+'">'+esc(day.label||'Día '+(i+1))+'</option>').join('')+
        '</select></label><p data-training-status class="muted" role="status"></p><div data-training-sheets></div>'+
        '<div class="actions"><button type="button" data-training-pdf="0">Descargar día en PDF A4</button></div></section>'+
        '<details><summary>Consultar ficha de ejercicios en texto</summary>'+days.map((day,i)=>trainingDay(day,i,false)).join('')+'</details>':
        days.map((day,i)=>trainingDay(day,i,includeImages)).join(''));
  }else if(plan.kind==='nutrition'){
    content=nutritionPreview(data);
  }else{
    content=supplementsPreview(data);
  }
  return '<h2>'+esc(plan.title)+'</h2><p>'+esc(plan.starts_on)+' '+(plan.ends_on?'a '+esc(plan.ends_on):'')+'</p>'+content;
}
export function mountTrainingPreview(host,plan){
  const preview=host.querySelector('.assigned-routine');
  if(!preview)return;
  const day=preview.querySelector('[data-training-day]');
  const status=preview.querySelector('[data-training-status]');
  const sheets=preview.querySelector('[data-training-sheets]');
  let revision=0;
  async function draw(){
    const version=++revision;
    const routine=plan.payload?.days?.[Number(day.value)]?.routine;
    preview.querySelector('[data-training-pdf]').dataset.trainingPdf=day.value;
    sheets.replaceChildren();
    if(!routine)return;
    status.textContent='Preparando la vista A4…';
    try{
      const {pages,failed}=await renderTrainingSheets([routine]);
      if(version!==revision||!preview.isConnected)return;
      const images=pages.map((bytes,index)=>{
        const image=new Image();
        image.alt=day.options[day.selectedIndex].text+' · Hoja A4 '+(index+1)+' de '+pages.length;
        const url=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
        image.src=url;
        image.decode().catch(()=>{}).finally(()=>URL.revokeObjectURL(url));
        return image;
      });
      sheets.replaceChildren(...images);
      status.textContent=failed?'Algunas fotografías no están disponibles.':'';
    }catch{
      if(version===revision&&preview.isConnected)status.textContent='No se pudo preparar la vista A4. Podés consultar los ejercicios en texto.';
    }
  }
  day.addEventListener('change',draw);
  draw();
}
const documentHeader=title=>'<header><img src="'+home.href+'brand.svg" alt=""> FEDE AGUIRRE FIT · '+esc(title)+'</header>';

function printDocument(markup,urls=[]){
  const sheet=document.createElement('div');
  sheet.className='print-sheet';
  sheet.style.display='none';
  sheet.innerHTML=markup;
  const dispose=()=>{sheet.remove();urls.forEach(url=>URL.revokeObjectURL(url));};
  document.querySelector('#app').append(sheet);
  addEventListener('afterprint',dispose,{once:true});
  window.print();
}
export function printPlan(plan) {
  printDocument(documentHeader(titleByKind[plan.kind])+planPreview(plan));
}
export function printTracking(title,markup){
  printDocument(documentHeader(title)+markup);
}

export async function printDelivery(student,selected,instructions){
  const training=selected.find(plan=>plan.kind==='training');
  const days=(training?.payload?.days || []).map(day=>day.routine);
  let urls=[];
  if(days.length){
    const result=await renderTrainingSheets(days);
    if(result.failed&&!confirm('Algunas fichas no tienen fotografía disponible. ¿Continuar con la entrega?'))return;
    urls=result.pages.map(bytes=>URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'})));
    try{
      await Promise.all(urls.map(url=>{const image=new Image();image.src=url;return image.decode();}));
    }catch(error){urls.forEach(url=>URL.revokeObjectURL(url));throw error;}
  }
  const sheets=urls.map((url,i)=>'<section class="delivery-training"><img src="'+url+'" alt="Hoja '+(i+1)+' de entrenamiento"></section>').join('');
  const modules=selected.filter(plan=>plan.kind!=='training').map(plan=>'<section class="delivery-section">'+
    documentHeader(titleByKind[plan.kind])+'<p>'+esc(student.name)+'</p>'+planPreview(plan)+'</section>').join('');
  const general=instructions?'<section class="delivery-section">'+documentHeader('Indicaciones generales')+
    '<h2>Indicaciones generales</h2><p>'+esc(student.name)+'</p><p class="delivery-instructions">'+esc(instructions)+'</p></section>':'';
  printDocument(sheets+modules+general,urls);
}

function renderTrainingSheets(days){
  return new Promise((resolve,reject)=>{
    const frame=document.createElement('iframe');
    frame.className='pdf-frame';
    frame.title='Preparación del PDF de entrega';
    frame.src=home.href+'?rutina-privada=pdf&v=estabilidad1';
    const finish=()=>{
      clearTimeout(timeout);
      removeEventListener('message',receive);
      frame.remove();
    };
    const fail=()=>{finish();reject(new Error('No se pudieron preparar las hojas de entrenamiento.'))};
    const timeout=setTimeout(fail,120000);
    function receive(event){
      if(event.origin!==location.origin || event.source!==frame.contentWindow || event.data?.scope!=='fit-private-routine')return;
      if(event.data.action==='ready')frame.contentWindow.postMessage({scope:'fit-private-routine',action:'render-sheets',data:days},location.origin);
      if(event.data.action==='rendered-sheets'){finish();resolve(event.data);}
      if(event.data.action==='render-failed')fail();
    }
    addEventListener('message',receive);
    document.body.append(frame);
  });
}
export function printTraining(plan,key) {
  const days=plan?.payload?.days || [];
  const routines=key==='all'?days.map(day=>day.routine):[days[Number(key)]?.routine].filter(Boolean);
  if(!routines.length)return;
  const frame=document.createElement('iframe');
  frame.className='pdf-frame';
  frame.title='Exportación de entrenamiento';
  frame.src=home.href+'?rutina-privada=pdf&v=estabilidad1';
  const post=(action,data)=>frame.contentWindow.postMessage({scope:'fit-private-routine',action,data},location.origin);
  const close=()=>{removeEventListener('message',receive);frame.remove();clearTimeout(timeout);};
  const timeout=setTimeout(close,120000);
  function receive(event){
    if(event.origin!==location.origin || event.source!==frame.contentWindow || event.data?.scope!=='fit-private-routine')return;
    if(event.data.action==='ready')post('load',routines[0]);
    if(event.data.action==='loaded')post('pdf',routines);
    if(event.data.action==='pdf-finished')close();
  }
  addEventListener('message',receive);
  document.body.append(frame);
}
