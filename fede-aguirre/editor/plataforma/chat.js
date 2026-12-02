
import {db,esc,run,when} from './api.js';
import {compressPhoto} from './progress.js?v=camara1';

const media={
 'image/jpeg':['jpg',1100000],'image/png':['png',1100000],'image/webp':['webp',1100000],
 'video/mp4':['mp4',4800000],'video/webm':['webm',4800000],'video/quicktime':['mov',4800000],
 'audio/mp4':['m4a',3800000],'audio/x-m4a':['m4a',3800000],'audio/webm':['webm',3800000],
 'audio/ogg':['ogg',3800000],'audio/wav':['wav',3800000],'audio/mpeg':['mp3',3800000],
 'application/pdf':['pdf',4200000],
};
const bucket=(name='fede-fit-chat')=>db.storage.from(name);
const attachmentPath=(student,id,ext)=>student+'/chat/'+id+'.'+ext;
const fold=name=>String(name??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const fmtClock=v=>String(v||'').slice(0,5);
export const chatHub=async()=>await run(db.rpc('fit_message_hub'))||[];

async function fileDetails(file){
 if(!file?.size)return null;
 const original=file.name||'Adjunto';
 let type=file.type.split(';')[0],blob=file;
 if(file.type.startsWith('image/')){
  blob=await compressPhoto(file);type='image/jpeg';
 }
 const [ext,limit]=media[type]||[];
 if(!ext||blob.size>limit)throw new Error('Elegí una foto, video MP4/WebM/MOV, audio o PDF que respete el límite indicado.');
 return {blob,ext,type,label:(original.trim()||'Adjunto').slice(0,125)};
}
function messageStatus(item,user){
 const mine=item.author_id===user;
 return when(item.created_at)+(item.automatic?' · Respuesta automática':mine?(item.seen_at?' · Leído':' · Enviado'):'');
}
function messageHTML(item,user){
 const mine=item.author_id===user;
 return '<article class="chat-message '+(mine?'sent':'received')+'"><p>'+esc(item.body)+'</p>'+
  (item.attachment_ext?'<button type="button" data-attachment="'+esc(item.id)+'">Abrir '+esc(item.attachment_label)+'</button><div data-media="'+esc(item.id)+'"></div>':'')+
  '<small data-chat-date>'+esc(messageStatus(item,user))+'</small></article>';
}
export function mountChat(host,{user,students,coach=false,initialStudent='',changed,feedback}){
 const eligible=students.filter(s=>s.user_id);
 if(!eligible.length){
  host.innerHTML='<p class="muted">La mensajería estará disponible cuando el alumno tenga su portal vinculado.</p>';
  return ()=>{};
 }
 let current=eligible.find(s=>s.id===initialStudent)||eligible[0];
 let conversations=[],messages=[],query='',people='',limit=60,disposed=false,reloading=false,again=false,revision=0;
 let channel,recording,stream,recorded,recordingTimer;
 const urls=new Set();
 host.innerHTML='<div class="fit-chat">'+(coach?'<aside><label>Buscar alumno<input type="search" data-chat-people></label>'+
  '<div data-chat-list></div><details><summary>Horario de atención</summary><form data-chat-settings><fieldset><legend>Días de atención</legend>'+
  ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map((name,i)=>'<label><input type="checkbox" name="days" value="'+(i+1)+'"'+(i<5?' checked':'')+'> '+name+'</label>').join('')+
  '</fieldset><label>Desde<input name="from" type="time" value="09:00" required></label>'+
  '<label>Hasta<input name="until" type="time" value="18:00" required></label>'+
  '<label>Respuesta fuera de horario<textarea name="reply" maxlength="600"></textarea></label><button type="submit">Guardar horario</button></form></details></aside>':'')+
  '<div class="chat-conversation"><header><h3 data-chat-title></h3><button type="button" data-chat-dossier'+(coach?'':' hidden')+'>Abrir expediente</button></header>'+
  '<label>Buscar mensajes<input type="search" data-chat-search></label><div class="chat-history" aria-live="polite" data-chat-history></div>'+
  '<button type="button" data-chat-more hidden>Ver mensajes anteriores</button>'+
  '<form data-chat-send><label>Mensaje<textarea name="message" maxlength="2000" rows="2"></textarea></label>'+
  '<div class="actions"><label>Adjuntar archivo<input name="attachment" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,audio/*,application/pdf"></label>'+
  '<button type="button" data-chat-record>Grabar audio</button><button class="primary" type="submit">Enviar</button></div>'+
  '<p class="muted">Videos hasta 4,8 MB, PDF hasta 4,2 MB y audios hasta 3,8 MB. Las fotos se comprimen.</p>'+
  '<p data-chat-file role="status"></p></form></div></div>';
 const $=attr=>host.querySelector('[data-chat-'+attr+']');
 const history=$('history'),send=$('send');
 function clearAttachments(){
  for(const url of urls)URL.revokeObjectURL(url);
  urls.clear();
 }
 function renderList(){
  const list=$('list');
  if(!list)return;
  const hub=new Map(conversations.map(row=>[row.student_id,row]));
  const ordered=[...eligible].filter(pupil=>fold(pupil.name).includes(fold(people))).sort((a,b)=>{
   const x=hub.get(a.id),y=hub.get(b.id);
   return Number(y?.unread||0)-Number(x?.unread||0)||
    (Date.parse(y?.last_message_at)||0)-(Date.parse(x?.last_message_at)||0)||a.name.localeCompare(b.name,'es');
  });
  list.innerHTML=ordered.map(row=>{
   const unread=Number(hub.get(row.id)?.unread||0);
   return '<button type="button" data-chat-pupil="'+esc(row.id)+'"'+(row.id===current.id?' aria-current="true"':'')+'>'+esc(row.name)+
    (unread?'<span class="notice-count" aria-label="'+unread+' mensajes sin leer">'+unread+'</span>':'')+'</button>';
  }).join('')||'<p class="muted">Sin coincidencias.</p>';
 }
 function renderMessages(rows,{newer=false}={}){
  const stick=history.scrollHeight-history.scrollTop-history.clientHeight<55;
  const height=history.scrollHeight,position=history.scrollTop;
  clearAttachments();
  history.innerHTML=rows.map(row=>messageHTML(row,user.id)).join('')||'<p class="muted">'+(query?'No se encontraron mensajes.':'Todavía no hay mensajes.')+'</p>';
  if(newer||stick)history.scrollTop=history.scrollHeight;
  else history.scrollTop=position+Math.max(0,history.scrollHeight-height);
 }
 async function refresh(reset=false){
  if(disposed)return;
  if(reloading){again=true;return;}
  reloading=true;
  try{
   const id=current.id,version=revision;
   let statement=db.from('fit_messages').select('*').eq('student_id',id).order('created_at',{ascending:false}).limit(limit);
   if(query)statement=statement.ilike('body','%'+query.replace(/[%_\\]/g,'\\$&')+'%');
   const [rows,hub]=await Promise.all([run(statement),coach?chatHub():Promise.resolve([])]);
   if(disposed||version!==revision)return;
   conversations=hub;renderList();
   rows.reverse();
   if(!reset&&rows.length===messages.length&&rows.every((item,index)=>item.id===messages[index].id)){
    [...history.querySelectorAll('[data-chat-date]')].forEach((node,index)=>{
     const value=messageStatus(rows[index],user.id);
     if(node.textContent!==value)node.textContent=value;
    });
    messages=rows;
   }else{
    messages=rows;renderMessages(messages,{newer:reset});
   }
   $('more').hidden=rows.length<limit;
   if(!query&&messages.length&&messages.some(item=>item.author_id!==user.id&&!item.seen_at)&&document.visibilityState==='visible'){
    await run(db.rpc('fit_read_messages',{p_student:id,p_before:messages.at(-1).created_at}));
    if(coach){conversations=await chatHub();if(!disposed)renderList();}
   }
  }catch(error){if(!disposed)feedback(error.message,true);}
  finally{reloading=false;if(again){again=false;refresh(true);}}
 }
 function releaseAudio(){
  clearTimeout(recordingTimer);
  stream?.getTracks().forEach(track=>track.stop());stream=null;
 }
 function stopRecording(){
  if(recording?.state==='recording')recording.stop();
  releaseAudio();
 }
 if(coach){
  $('people').oninput=event=>{people=event.target.value;renderList();};
  $('list').onclick=event=>{
   const target=event.target.closest('[data-chat-pupil]'), pupil=eligible.find(row=>row.id===target?.dataset.chatPupil);
   if(pupil&&pupil.id!==current.id){
    stopRecording();recorded=null;send.reset();$('file').textContent='';
    current=pupil;revision++;messages=[];limit=60;query='';$('search').value='';
    $('title').textContent=current.name;changed?.(current.id);renderList();refresh(true);
   }
  };
  $('dossier').onclick=()=>host.dispatchEvent(new CustomEvent('fit-chat-dossier',{bubbles:true,detail:current.id}));
  const settings=$('settings');
  run(db.from('fit_chat_settings').select('*').eq('coach_id',user.id).maybeSingle()).then(row=>{
   if(!row||disposed)return;
   for(const day of settings.querySelectorAll('[name=days]'))day.checked=row.days.includes(Number(day.value));
   settings.elements.from.value=fmtClock(row.available_from);
   settings.elements.until.value=fmtClock(row.available_until);
   settings.elements.reply.value=row.auto_reply;
  }).catch(error=>feedback(error.message,true));
  settings.onsubmit=async event=>{
   event.preventDefault();
   const data=new FormData(settings),days=data.getAll('days').map(Number);
   if(!days.length||data.get('from')>=data.get('until')){feedback('Indicá al menos un día y un horario de salida posterior al de entrada.',true);return;}
   try{
    await run(db.from('fit_chat_settings').upsert({coach_id:user.id,days,available_from:data.get('from'),available_until:data.get('until'),auto_reply:data.get('reply').trim()}));
    feedback('Horario de atención guardado.');
   }catch(error){feedback(error.message,true);}
  };
 }
 $('title').textContent=coach?current.name:'Contactar a mi entrenador';
 let debounce;
 $('search').oninput=event=>{query=event.target.value.trim();revision++;limit=60;clearTimeout(debounce);debounce=setTimeout(()=>refresh(true),220);};
 $('more').onclick=()=>{limit+=60;refresh();};
 $('record').hidden=!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder;
 $('record').onclick=async()=>{
  const button=$('record');
  if(recording?.state==='recording'){stopRecording();return;}
  button.disabled=true;
  try{
   const version=revision;
   const mic=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
   if(disposed||version!==revision){mic.getTracks().forEach(track=>track.stop());return;}
   stream=mic;
   const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
   const recorder=new MediaRecorder(stream,mime?{mimeType:mime}:{});
   recording=recorder;
   const parts=[];
   recorder.ondataavailable=event=>{if(event.data.size)parts.push(event.data);};
   recorder.onstop=()=>{
    releaseAudio();
    if(disposed||version!==revision)return;
    const type=recorder.mimeType.split(';')[0],ext=media[type]?.[0];
    button.textContent='Grabar audio';
    if(!ext){$('file').textContent='Formato de grabación no compatible. Podés adjuntar un audio.';return;}
    recorded=new File(parts,'Audio.'+ext,{type});
    send.elements.attachment.value='';
    $('file').textContent='Audio listo para enviar.';
   };
   recording.start();button.textContent='Detener grabación';
   $('file').textContent='Grabando. Máximo 60 segundos.';
   recordingTimer=setTimeout(stopRecording,60000);
  }catch{$('file').textContent='No se pudo abrir el micrófono. Podés adjuntar un archivo de audio.';}
  finally{button.disabled=false;}
 };
 send.elements.attachment.onchange=()=>{recorded=null;$('file').textContent='';};
 send.onsubmit=async event=>{
  event.preventDefault();
  if(recording?.state==='recording'){feedback('Detené la grabación antes de enviar.',true);return;}
  const student=current.id,body=send.elements.message.value.trim();
  const selected=send.elements.attachment.files?.[0]||recorded;
  if(!body&&!selected)return;
  const button=event.submitter,id=crypto.randomUUID();
  let object, sent=false;
  button.disabled=true;
  try{
   const file=await fileDetails(selected);
   if(file){
    object=attachmentPath(student,id,file.ext);
    await run(bucket().upload(object,file.blob,{contentType:file.type}));
   }
   await run(db.rpc('fit_send_message',{p_id:id,p_student:student,p_body:body,p_suffix:file?.ext||null,p_label:file?.label||null}));
   sent=true;
   if(!disposed&&current.id===student){send.reset();recorded=null;$('file').textContent='';await refresh(true);}
  }catch(error){
   if(object&&!sent)await run(bucket().remove([object])).catch(()=>{});
   if(!disposed)feedback(error.message,true);
  }finally{button.disabled=false;}
 };
 history.onclick=async event=>{
  const button=event.target.closest('[data-attachment]');
  if(!button)return;
  const row=messages.find(item=>item.id===button.dataset.attachment);
  if(!row)return;
  button.disabled=true;
  try{
   const blob=await run(bucket(row.attachment_bucket||'fede-fit-progress').download(attachmentPath(row.student_id,row.id,row.attachment_ext)));
   if(!button.isConnected)return;
   const url=URL.createObjectURL(blob);urls.add(url);
   const type=row.attachment_mime.split('/')[0];
   const node=document.createElement(type==='image'?'img':type==='audio'?'audio':type==='video'?'video':'a');
   if(node.tagName==='A'){node.href=url;node.download=row.attachment_label;node.textContent='Descargar '+row.attachment_label;}
   else{node.src=url;if(type==='image')node.alt=row.attachment_label;else node.controls=true;}
   button.nextElementSibling.replaceChildren(node);
  }catch(error){feedback(error.message,true);}finally{button.disabled=false;}
 };
 renderList();
 channel=db.channel('fit-chat-'+crypto.randomUUID()).on('postgres_changes',{event:'*',schema:'public',table:'fit_messages'},()=>refresh()).subscribe();
 const interval=setInterval(()=>{if(document.visibilityState==='visible')refresh();},20000);
 const visibility=()=>{if(document.visibilityState==='visible')refresh();};
 document.addEventListener('visibilitychange',visibility);
 refresh(true);
 return ()=>{
  disposed=true;stopRecording();clearInterval(interval);clearTimeout(debounce);clearAttachments();
  document.removeEventListener('visibilitychange',visibility);
  db.removeChannel(channel);
 };
}
