import {db,run,esc,download,home,dateKey} from './api.js';

const oldKey='fede-fit-coach-v1';
const oldStudents=()=>{
  try {return JSON.parse(localStorage.getItem(oldKey) || '{}').students || [];}
  catch{return [];}
};
async function bytesAsBase64(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(reader.error);
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(blob);
  });
}
async function allRows(table,order='id'){
  const result=[];
  for(let first=0;;first+=500){
    const rows=await run(db.from(table).select('*').order(order).range(first,first+499));
    result.push(...rows);
    if(rows.length<500)return result;
  }
}
export async function makeBackup(user,model){
  const names=['fit_students','fit_questionnaires','fit_assigned_questionnaires','fit_notes','fit_plans','fit_events','fit_checkins',
    'fit_checkin_private','fit_payments','fit_notifications','fit_messages','fit_chat_settings'];
  const indexes={fit_checkin_private:'checkin_id',fit_chat_settings:'coach_id'};
  const data=Object.fromEntries(await Promise.all(names.map(async name=>[name,await allRows(name,indexes[name]||'id')])));
  const storage=db.storage.from('fede-fit-progress'),photos=[];
  for(const student of data.fit_students.filter(s=>s.photo_consent)){
    for(let offset=0;;offset+=100){
      const items=await run(storage.list(student.id,{limit:100,offset,sortBy:{column:'name',order:'asc'}}));
      for(const item of items.filter(x=>x.id)){
        const path=student.id+'/'+item.name,blob=await run(storage.download(path));
        photos.push({path,type:blob.type,content:await bytesAsBase64(blob)});
      }
      if(items.length<100)break;
    }
  }
  for(const row of data.fit_checkins){
    for(const position of row.photo_positions || []){
      const path=row.student_id+'/'+row.id+'/'+position+'.jpg';
      const blob=await run(storage.download(path));
      photos.push({path,type:blob.type,content:await bytesAsBase64(blob)});
    }
  }
  const attachments=[];
  for(const row of data.fit_messages){
    if(!row.attachment_ext)continue;
    const path=row.student_id+'/chat/'+row.id+'.'+row.attachment_ext;
    const bucket=row.attachment_bucket||'fede-fit-progress';
    const blob=await run(db.storage.from(bucket).download(path));
    attachments.push({bucket,path,type:blob.type,content:await bytesAsBase64(blob)});
  }
  const coach=await run(db.from('fit_coaches').select('display_name,whatsapp').eq('user_id',user.id).single());
  const invitations=await run(db.rpc('fit_invite_inbox'));
  const [offers,collection]=await Promise.all([
    allRows('fit_commercial_offers'),run(db.from('fit_collection_settings').select('*').eq('coach_id',user.id).maybeSingle())
  ]);
  download('fede-fit-respaldo-'+dateKey()+'.json',JSON.stringify({format:'fede-fit-portable-v1',
    exported_at:new Date().toISOString(), coach, data:{...data,fit_commercial_offers:offers,
      fit_collection_settings:collection?[collection]:[]}, invitations, photos, attachments}));
}
const legacyEventKinds={'Entrenamiento':'training','Control':'checkin','Mediciones':'measurement','Revisión de dieta':'nutrition','Seguimiento':'checkin','Otro':'plan'};
async function mapExercises(){
  const response=await fetch(new URL('?modo-local=1',home));
  if(!response.ok)throw new Error('No se pudo consultar el catálogo para importar rutinas.');
  const html=await response.text(), match=html.match(/const EXERCISES\s*=\s*(\[[^\r\n]*\]);/);
  if(!match)throw new Error('El catálogo local no está disponible.');
  return new Map(JSON.parse(match[1]).map(row=>[row.id,row.sourceId]));
}
async function legacyPayload(record){
  const plans=[];
  const exercises=await mapExercises();
  for(const row of record.routines || []){
    const data=row.data;
    if(!Array.isArray(data?.items))throw new Error('Una rutina local tiene un formato desconocido.');
    plans.push({kind:'training',title:data.group || 'Rutina local',payload:{days:[{label:'Día '+(data.day || '1'),
      routine:{brand:data.brand || 'FEDE AGUIRRE',group:data.group,day:data.day,modelSex:record.sex,
        pageLayout:data.pageLayout,combinations:data.combinations,
        items:data.items.map(({id,name,pose,muscle,series,reps,rest,sourceId,technique,blockId,load,duration,observation})=>
          ({id,name,pose,muscle,series,reps,rest,technique,blockId,load,duration,observation,sourceId:sourceId || exercises.get(id) || null}))}}]}});
  }
  if(record.meals?.length) plans.push({kind:'nutrition',title:'Comidas importadas',payload:{professional:'',days:
    [{day:'Lunes',meals:record.meals.map(x=>({name:x.name,time:x.time,notes:x.detail,foods:[]}))}]}});
  if(record.supplements?.length) plans.push({kind:'supplements',title:'Suplementos importados',payload:{items:
    record.supplements.map(x=>({name:x.name,amount:x.amount,frequency:x.time,notes:x.detail,state:'active'}))}});
  const events=(record.events || []).map(x=>({title:x.title,kind:legacyEventKinds[x.type] || 'plan',when:x.date+'T'+(x.time || '12:00'),
    status:x.status==='Realizado'?'done':'pending',notes:x.detail || ''}));
  const checkins=(record.progress || []).filter(x=>x.weight || x.waist || x.detail).map(x=>(
    {date:x.date,weight:x.weight || null,waist:x.waist || null,adherence:null,notes:x.detail || ''}));
  return {questionnaire:record.questionnaire || null,notes:[record.goal,record.notes].filter(Boolean).join('\n'),plans,events,checkins};
}
export function legacyPicker(host,feedback,done){
  let records=oldStudents();
  host.innerHTML='<label><span>O abrir respaldo JSON del editor anterior</span><input type="file" accept=".json,application/json"></label>'+
    '<form><label><span>Expediente local</span><select name="record" required></select></label>'+
    '<label><span>Correo verificado para asociar más adelante</span><input type="email" name="email" required maxlength="254"></label>'+
    '<button class="primary" type="submit">Importar como expediente en evaluación</button></form>';
  const picker=host.querySelector('select');
  const options=()=>picker.innerHTML='<option value="">Seleccioná un expediente</option>'+
    records.map((row,i)=>'<option value="'+i+'">'+esc(row.name)+'</option>').join('');
  options();
  host.querySelector('input[type=file]').onchange=async event=>{
    try{
      const file=event.target.files[0];
      if(!file || file.size>20000000)throw new Error('Elegí un respaldo JSON de hasta 20 MB.');
      const data=JSON.parse(await file.text()), incoming=data.state?.students || data.students;
      if(!Array.isArray(incoming)||!incoming.every(row=>typeof row.id==='string'&&typeof row.name==='string'))throw new Error('El respaldo no tiene expedientes compatibles.');
      records=incoming; options();feedback('Respaldo leído. Seleccioná el expediente que querés importar.');
    }catch(error){feedback(error.message,true);}
  };
  host.querySelector('form').onsubmit=async event=>{
    event.preventDefault();
    if(picker.value==='')return;
    const record=records[Number(picker.value)];
    event.submitter.disabled=true;
    try{
      const payload=await legacyPayload(record);
      await run(db.rpc('fit_import_student',{p_legacy:record.id,p_name:record.name,p_email:event.target.elements.email.value,
        p_phone:record.phone || '',p_model:record.sex==='femenino'?'femenino':'masculino',p_data:payload}));
      await done('Expediente migrado. El respaldo original se conservó.');
    }catch(error){feedback(error.message,true);}finally{event.submitter.disabled=false;}
  };
}
