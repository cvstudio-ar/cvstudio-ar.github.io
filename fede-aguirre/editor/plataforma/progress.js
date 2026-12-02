import {dateKey,db,esc,run,when} from './api.js';
import {activityStatus,controlKinds} from './agenda.js?v=estabilidad1';
import {guidedCapture} from './guided-camera.js?v=1';

export const positions={
  frente:['Frente','Mirando a la cámara con el cuerpo de frente.'],
  dorso:['Dorso','De espaldas a la cámara.'],
  costado:['Costado','Vista lateral derecha, con el hombro derecho hacia la cámara.'],
  perfil:['Perfil','Vista lateral izquierda, con el hombro izquierdo hacia la cámara.']
};
const measurements={chest:'Pecho',hip:'Cadera',arm:'Brazo',thigh:'Muslo'};
const bucket=()=>db.storage.from('fede-fit-progress');
const filePath=(studentId,recordId,position)=>studentId+'/'+recordId+'/'+position+'.jpg';
const guidedPhotos=new WeakMap();
const btn=(label,action,id='')=>'<button type="button" data-action="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
const numeric=(name,label,val,min,max,step='.1')=>'<label>'+label+'<input type="number" name="'+name+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(val??'')+'"></label>';
const num=v=>v===''||v===undefined?null:Number(v);
const qty=(value,unit)=>value==null?'—':new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(Number(value))+' '+unit;
const diff=(current,base)=>current==null||base==null?'—':new Intl.NumberFormat('es-AR',{signDisplay:'exceptZero',maximumFractionDigits:2}).format(Number(current)-Number(base))+' kg';
export const pendingControls=events=>events.filter(e=>e.status==='pending'&&controlKinds.includes(e.kind))
  .sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at));
const sorted=rows=>[...rows].sort((a,b)=>b.recorded_on.localeCompare(a.recorded_on)||b.created_at.localeCompare(a.created_at));
const measures=row=>[row.waist!=null?'Cintura '+qty(row.waist,'cm'):'',...Object.entries(measurements).filter(([k])=>row.measurements?.[k]!=null)
  .map(([k,label])=>label+' '+qty(row.measurements[k],'cm'))].filter(Boolean).join(' · ');
const state=row=>row.reviewed_at?'Revisado':'Recibido';
function notes(label,value){
  return value?'<p class="tracking-note"><b>'+label+'</b><br>'+esc(value)+'</p>':'';
}
const initialRecord=row=>!!(row.initial_invitation_id||row.initial_questionnaire_id);
function dateLabel(row){return (initialRecord(row)?'Fotos iniciales · ':'')+row.recorded_on+' · '+when(row.created_at);}

function controlForm(student,pending,{coach,record,chosen}){
  const picker=!record&&pending.length>0?'<label>Control programado<select name="event">'+
    ((coach||student.allow_checkins)?'<option value="">Registro sin actividad programada</option>':'')+
    pending.map((e,i)=>'<option value="'+esc(e.id)+'"'+((chosen===e.id||!coach&&!chosen&&i===0)?' selected':'')+'>'+
    esc(e.title+' · '+when(e.scheduled_at))+'</option>').join('')+'</select></label>':'';
  const photoForm=coach?'':'<fieldset><legend>Fotos privadas del control (opcionales)</legend><p class="muted">'+
    'Podés usar la cámara o la galería del celular. Las imágenes se comprimen antes de subirlas.</p><div class="grid">'+
    Object.entries(positions).map(([key,[label,tip]])=>'<div><label>'+label+'<small>'+esc(tip)+'</small><input name="'+key+
    '" type="file" accept="image/*"></label>'+btn('Usar cámara guiada · '+label,'control-camera',key)+
    '<small data-camera-file="'+key+'" role="status"></small></div>').join('')+'</div><label class="tracking-check"><input type="checkbox" name="photoConsent"> Autorizo a mi entrenador a consultar estas fotos privadas para mi seguimiento.</label></fieldset>';
  return '<form data-form="tracking-control" data-student="'+esc(student.id)+'" data-id="'+esc(record?.id||crypto.randomUUID())+
    '" data-original-event="'+esc(record?.event_id)+'">'+picker+'<div class="grid"><label>Fecha del registro<input type="date" name="date" required max="'+
    dateKey()+'" value="'+esc(record?.recorded_on||dateKey())+'"></label>'+
    numeric('weight','Peso (kg)',record?.weight,20,350)+numeric('waist','Cintura (cm)',record?.waist,30,300)+
    Object.entries(measurements).map(([key,label])=>numeric(key,label+' (cm)',record?.measurements?.[key],1,350)).join('')+
    numeric('adherence','Cumplimiento (%)',record?.adherence,0,100,1)+'</div><label>'+
    (coach?'Observaciones del registro (visibles para el alumno)':'Observaciones del alumno')+
    '<textarea name="notes" maxlength="2000">'+esc(record?.notes)+'</textarea></label>'+photoForm+
    '<div class="actions"><button class="primary" type="submit">'+(coach?'Guardar control':'Enviar control')+'</button>'+
    (record?btn('Volver al historial','control-close'):'')+'</div></form>';
}
function chart(rows,key,label,unit){
  const data=rows.filter(row=>row[key]!=null).slice(0,30).reverse();
  if(data.length<2)return '';
  const values=data.map(row=>Number(row[key])),min=Math.min(...values),max=Math.max(...values);
  const coordinates=values.map((value,i)=>((24+552*i/(values.length-1))+','+(144-113*(value-min)/Math.max(max-min,1)))).join(' ');
  return '<div><h4>'+label+'</h4><svg class="chart" viewBox="0 0 600 160" role="img" aria-label="'+
    esc(data.map(row=>row.recorded_on+': '+qty(row[key],unit)).join(', '))+
    '"><path d="M24 20v124h552" fill="none" stroke="#687e6a"/><polyline points="'+coordinates+'"/></svg></div>';
}
function reviewForm(row,privateNote){
  return '<form data-form="tracking-review" data-id="'+esc(row.id)+'"><label>Observación para compartir con el alumno'+
    '<textarea name="shared" maxlength="2000">'+esc(row.shared_feedback)+'</textarea></label>'+
    '<label>Observación privada del entrenador<textarea name="private" maxlength="2000">'+esc(privateNote)+
    '</textarea></label><button class="primary" type="submit">'+(row.reviewed_at?'Guardar revisión':'Marcar como revisado')+'</button></form>';
}
function controlDetail(row,coach,privateNote){
  return '<section class="tracking-record"><h4>Control del '+esc(row.recorded_on)+' · '+state(row)+'</h4><p>'+
    esc('Peso '+qty(row.weight,'kg')+(measures(row)?' · '+measures(row):'')+(row.adherence!=null?' · '+row.adherence+'% cumplido':''))+
    '</p>'+notes('Observaciones del registro',row.notes)+notes('Observación compartida',row.shared_feedback)+
    (row.photo_positions?.length?'<div class="tracking-photo-grid">'+row.photo_positions.map(key=>
      '<figure><figcaption>'+esc(positions[key][0])+' · '+esc(row.recorded_on)+'</figcaption>'+
      '<button type="button" data-action="control-photo" data-id="'+esc(row.id)+'" data-position="'+key+'">Ver foto privada</button>'+
      '<div class="photo-preview"></div></figure>').join('')+'</div>':'')+
    (coach?reviewForm(row,privateNote):'')+'<div class="actions">'+(coach?btn('Editar registro','control-edit',row.id):'')+
    btn('Cerrar control','control-close')+'</div></section>';
}
function comparisonPicker(rows){
  const available=rows.filter(row=>row.photo_positions?.length);
  if(available.length<2)return '<p class="muted">Las comparativas se habilitan al contar con dos controles con fotos.</p>';
  const options=available.map(row=>'<option value="'+esc(row.id)+'">'+esc(dateLabel(row))+'</option>');
  return '<form data-form="tracking-compare"><div class="grid"><label>Fecha de referencia<select name="before">'+[...options].reverse().join('')+
    '</select></label><label>Fecha a comparar<select name="after">'+options.join('')+'</select></label></div>'+
    '<button type="submit">Comparar fechas</button></form><div data-comparison></div>';
}
export function progressView(student,detail,{coach=false,selected='',editing=false,chosen='',privateNotes=[]}={}){
  const rows=sorted(detail.checkins.filter(row=>!initialRecord(row)||row.photo_positions?.length));
  const weights=rows.filter(row=>row.weight!=null);
  const newest=weights[0]?.weight,base=weights.at(-1)?.weight,previous=weights[1]?.weight;
  const pending=pendingControls(detail.events),now=Date.now();
  const next=pending.find(e=>Date.parse(e.scheduled_at)>=now);
  const record=rows.find(row=>row.id===selected);
  const stats=[['Peso inicial',qty(base,'kg')],['Peso actual',qty(newest,'kg')],['Variación total',diff(newest,base)],
    ['Desde el control anterior',diff(newest,previous)],['Último control',rows[0]?.recorded_on||'—'],
    ['Próximo control',next?when(next.scheduled_at):'—']];
  const card='<div class="tracking-metrics">'+stats.map(([label,value])=>'<div><span>'+label+'</span><strong>'+esc(value)+'</strong></div>').join('')+'</div>';
  const linked=new Map(rows.filter(r=>r.event_id).map(r=>[r.event_id,r]));
  const scheduled=detail.events.filter(e=>controlKinds.includes(e.kind)&&e.status!=='cancelled').sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at));
  const events='<details'+(coach?'':' open')+'><summary>Controles programados ('+pending.length+' por completar)</summary>'+
    (scheduled.length?scheduled.map(e=>{
      const r=linked.get(e.id),isLate=e.status==='pending'&&Date.parse(e.scheduled_at)<now;
      return '<article class="tracking-record"><strong>'+esc(e.title)+'</strong><p>'+esc(when(e.scheduled_at)+' · '+
        (isLate?'Sin recibir · ':'')+activityStatus(e,r))+'</p>'+notes('Indicaciones del entrenador',e.notes)+
        (r?btn('Ver control','control-open',r.id):e.status==='pending'&&(coach||student.status==='active')?
          btn(coach?'Registrar control':'Completar control','control-start',e.id):'')+'</article>';
    }).join(''):'<p class="muted">Todavía no hay controles agendados.</p>')+'</details>';
  const entry=record?
    (editing&&coach?controlForm(student,pending,{coach,record,chosen}):controlDetail(record,coach,privateNotes.find(x=>x.checkin_id===record.id)?.note)):
    (coach||student.status==='active'&&(student.allow_checkins||pending.length)?
      '<details'+(chosen?' open':'')+'><summary>'+(coach?'Registrar evolución manual':'Enviar mediciones y fotos')+'</summary>'+
      controlForm(student,pending,{coach,chosen})+'</details>':'');
  const table=rows.length?'<table class="tracking-table"><thead><tr>'+['Fecha','Peso','Variación','Medidas','Observaciones','Estado','Control'].map(label=>
    '<th scope="col">'+label+'</th>').join('')+'</tr></thead><tbody>'+rows.map((row,i)=>{
      const prior=rows.slice(i+1).find(r=>r.weight!=null);
      const cells=[['Fecha',row.recorded_on],['Peso',qty(row.weight,'kg')],['Variación',diff(row.weight,prior?.weight)],
        ['Medidas',measures(row)||'—'],['Observaciones',row.notes||'—'],['Estado',state(row)]];
      return '<tr>'+cells.map(([label,value])=>'<td data-label="'+label+'">'+esc(value)+'</td>').join('')+
        '<td>'+btn('Ver control','control-open',row.id)+'</td></tr>';
    }).join('')+'</tbody></table>':'<p class="muted">Todavía no hay controles registrados.</p>';
  return '<section class="tracking-section"><h3>Evolución física</h3>'+card+events+entry+
    '<h4>Historial cronológico</h4>'+table+'<div class="tracking-charts">'+chart(rows,'weight','Evolución del peso','kg')+
    chart(rows,'waist','Evolución de la cintura','cm')+'</div>'+
    (coach?'<h4>Comparativas fotográficas</h4>'+comparisonPicker(rows):'')+'</section>';
}

export async function compressPhoto(file){
  if(!file||!file.type.startsWith('image/')||file.size>16*1024*1024)
    throw new Error('Elegí una imagen de hasta 16 MB.');
  let image;
  try{image=await createImageBitmap(file);}catch{throw new Error('No pudimos abrir la foto. Probá con JPG, PNG o WebP.');}
  try{
    const scale=Math.min(1,1280/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const context=canvas.getContext('2d',{alpha:false});
    context.fillStyle='#fafafa';context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const encode=quality=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('No se pudo comprimir la foto.')),'image/jpeg',quality));
    let photo=await encode(.83);
    if(photo.size>950000)photo=await encode(.7);
    return photo;
  }finally{image.close();}
}
export async function saveControl(form){
  const data=Object.fromEntries(new FormData(form)),id=form.dataset.id,student=form.dataset.student;
  for(const [key,file] of guidedPhotos.get(form)||[])if(!data[key]?.size)data[key]=file;
  const selected=Object.keys(positions).filter(key=>data[key]?.size);
  const metrics=Object.fromEntries(Object.keys(measurements).filter(key=>data[key]!=='').map(key=>[key,num(data[key])]));
  if(!selected.length&&!data.notes.trim()&&![data.weight,data.waist,data.adherence].some(Boolean)&&!Object.keys(metrics).length){
    const existing=await run(db.from('fit_checkins').select('photo_positions').eq('id',id).eq('student_id',student).maybeSingle());
    if(!existing?.photo_positions?.length)throw new Error('Ingresá una medición, una observación o una foto.');
  }
  if(selected.length&&data.photoConsent!=='on')throw new Error('Confirmá el consentimiento antes de subir tus fotos.');
  if(selected.length){
    const prior=await run(db.from('fit_checkins').select('id').eq('id',id).eq('student_id',student).maybeSingle());
    if(prior)return id;
  }
  const uploaded=[];
  try{
    for(const key of selected){
      const path=filePath(student,id,key);
      const image=await compressPhoto(data[key]);
      await run(bucket().upload(path,image,{contentType:'image/jpeg'}));
      uploaded.push(path);
    }
    return await run(db.rpc('fit_save_control',{p_id:id,p_student:student,p_event:data.event||form.dataset.originalEvent||null,p_date:data.date,
      p_weight:num(data.weight),p_waist:num(data.waist),p_adherence:num(data.adherence),p_notes:data.notes,
      p_measurements:metrics,
      p_positions:selected,p_consent:data.photoConsent==='on'}));
  }catch(error){
    if(uploaded.length)await bucket().remove(uploaded).catch(()=>{});
    throw error;
  }
}
export async function captureControlPhoto(target,position){
  const form=target.form, spec=positions[position];
  if(!form||!spec)return;
  const [label,instruction]=spec;
  const file=await guidedCapture({position,label,instruction});
  if(!file||!form.isConnected)return;
  const pictures=guidedPhotos.get(form)||new Map();
  pictures.set(position,file);
  guidedPhotos.set(form,pictures);
  form.elements[position].value='';
  form.querySelector('[data-camera-file="'+position+'"]').textContent='Foto capturada. Se guardará al enviar el control.';
}
export function reviewControl(form){
  const data=Object.fromEntries(new FormData(form));
  return run(db.rpc('fit_review_control',{p_id:form.dataset.id,p_shared:data.shared,p_private:data.private}));
}
export async function showControlPhoto(student,record,position,target){
  const blob=await run(bucket().download(filePath(student.id,record,position)));
  const url=URL.createObjectURL(blob);
  const image=new Image();
  image.className='photo';image.alt=positions[position][0];
  image.addEventListener('load',()=>URL.revokeObjectURL(url),{once:true});
  image.addEventListener('error',()=>URL.revokeObjectURL(url),{once:true});
  image.src=url;
  target.closest('figure').querySelector('.photo-preview').replaceChildren(image);
}
export async function compareControls(form,student,records,target,print,privateNotes=[]){
  const {before,after}=Object.fromEntries(new FormData(form));
  if(before===after)throw new Error('Elegí dos controles de fechas distintas.');
  const selected=[before,after].map(id=>records.find(row=>row.id===id));
  if(selected.some(row=>!row)||selected[0].recorded_on===selected[1].recorded_on)throw new Error('Elegí dos controles de fechas distintas.');
  selected.sort((a,b)=>a.recorded_on.localeCompare(b.recorded_on));
  const assets=new Map(),urls=[];
  try{
    const files=selected.flatMap(row=>row.photo_positions.map(key=>({row,key})));
    const results=await Promise.all(files.map(async({row,key})=>{
      const blob=await run(bucket().download(filePath(student.id,row.id,key)));
      return {path:row.id+'/'+key,blob};
    }));
    for(const {path,blob} of results){
      const url=URL.createObjectURL(blob);urls.push(url);assets.set(path,url);
    }
    await Promise.all(urls.map(url=>{const image=new Image();image.src=url;return image.decode();}));
    const summary=(includePrivate=false)=>'<h2>Comparativa de evolución</h2><p>'+esc(student.name)+'</p><div class="tracking-pair">'+selected.map(row=>
      '<article><h3>'+esc(row.recorded_on)+'</h3><p>Peso '+esc(qty(row.weight,'kg'))+'</p><p>'+esc(measures(row))+'</p>'+
      notes('Observación compartida por el entrenador',row.shared_feedback)+
      (includePrivate?notes('Observación privada del entrenador',privateNotes.find(x=>x.checkin_id===row.id)?.note):'')+'</article>').join('')+'</div>';
    const photos=Object.entries(positions).map(([key,[label]])=>'<section class="tracking-comparison-position"><h3>'+label+
      '</h3><div class="tracking-pair">'+selected.map(row=>{
        const url=assets.get(row.id+'/'+key);
        return '<figure>'+(url?'<img src="'+url+'" alt="'+label+' del '+esc(row.recorded_on)+'">':'<p>Sin foto registrada</p>')+
          '<figcaption>'+esc(row.recorded_on)+'</figcaption></figure>';
      }).join('')+'</div></section>').join('');
    target.innerHTML='<div class="tracking-comparison">'+summary(true)+photos+'<button type="button" data-comparison-print>Descargar comparativa en PDF A4</button></div>';
    target.querySelector('[data-comparison-print]').onclick=()=>print('Comparativa de evolución','<div class="tracking-comparison">'+summary()+photos+'</div>');
    return ()=>urls.forEach(url=>URL.revokeObjectURL(url));
  }catch(error){urls.forEach(url=>URL.revokeObjectURL(url));throw error;}
}
