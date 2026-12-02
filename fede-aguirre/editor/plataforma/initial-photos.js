
import {db,run,esc} from './api.js';
import {guidedCapture} from './guided-camera.js?v=1';
import {compressPhoto} from './progress.js?v=camara1';

const positions=[
  ['frente','Frente','De frente a la cámara, de cuerpo completo y con los brazos ligeramente separados.'],
  ['dorso','Espalda','De espaldas a la cámara, de cuerpo completo y con los brazos ligeramente separados.'],
  ['perfil','Perfil','De costado, de cuerpo completo y con los brazos extendidos hacia adelante.'],
];
const bucket=()=>db.storage.from('fede-fit-progress');
export async function mountInitialPhotos(host,{student=null,token=null}={}){
  if(!host)return;
  const params={p_student:student,p_token:token};
  let record=await run(db.rpc('fit_initial_photo_record',{...params,p_consent:false}));
  if(!host.isConnected)return;
  if(!record){
    if(token)host.innerHTML='<p class="muted">Si las fotos iniciales todavía no están disponibles, podés incorporarlas después desde Evolución.</p>';
    return;
  }
  host.classList.add('tracking-section','initial-photos');
  let position=positions.findIndex(([key])=>!record.positions.includes(key));
  let busy=false;
  function draw(){
    const done=position<0;
    host.innerHTML='<h3>Fotografías iniciales</h3>'+(record.date?'<p class="muted">Fecha de referencia · '+esc(record.date)+'</p>':'')+
      '<ol class="initial-photo-steps">'+positions.map(([key,label],i)=>'<li'+(position===i?' aria-current="step"':'')+'>'+esc(label)+
      (record.positions.includes(key)?' · Guardada':' · Pendiente')+'</li>').join('')+'</ol>'+
      '<p>'+record.positions.length+' de 3 fotos guardadas</p>'+
      (record.id?'<div class="initial-photo-list">'+positions.filter(([key])=>record.positions.includes(key)).map(([key,label])=>
        '<figure><figcaption>'+esc(label)+'</figcaption><button type="button" data-initial-view="'+key+'">Ver foto privada</button><div data-image></div></figure>').join('')+'</div>':'')+
      (done||!record.editable?'':'<details><summary>Recomendaciones para las fotos</summary><p>Buscá buena iluminación, evitá el contraluz y usá un fondo neutro. Dejá el celular estable, usá ropa deportiva cómoda, encuadrá el cuerpo completo y mantené una postura natural. Repetí estas condiciones en futuros controles.</p></details>'+
        '<h4>'+esc(positions[position][1])+'</h4><p>'+esc(positions[position][2])+'</p>'+
        (!record.id?'<label class="tracking-check"><input type="checkbox" data-initial-consent> Autorizo el almacenamiento privado de estas fotos y su uso por mi entrenador para el seguimiento.</label>':'')+
        '<div class="actions"><button type="button" class="primary" data-initial-camera>Usar cámara guiada</button>'+
        '<label>Elegir desde la galería<input type="file" accept="image/*" data-initial-file></label></div>'+
        '<p class="muted">Podés completar las fotos pendientes en otro momento.</p>')+
      '<p role="status" data-initial-status></p>';
  }
  const announce=(message,error=false)=>{
    const status=host.querySelector('[data-initial-status]');
    if(status){status.textContent=message;status.classList.toggle('error',error);}
  };
  const approved=()=>record.id||host.querySelector('[data-initial-consent]')?.checked;
  const path=key=>record.student+'/'+record.id+'/'+key+'.jpg';
  async function save(file,key){
    if(!approved())throw new Error('Confirmá el consentimiento antes de guardar.');
    const image=await compressPhoto(file);
    if(!record.id)record=await run(db.rpc('fit_initial_photo_record',{...params,p_consent:true}));
    if(!record?.id)throw new Error('No se pudo registrar tu consentimiento. Volvé a intentar.');
    if(!record.positions.includes(key)){
      await run(bucket().upload(path(key),image,{contentType:'image/jpeg',upsert:true}));
      await run(db.rpc('fit_confirm_initial_photo',{p_record:record.id,p_position:key}));
      record=await run(db.rpc('fit_initial_photo_record',{...params,p_consent:false}));
    }
    position=positions.findIndex(([name])=>!record.positions.includes(name));
    if(host.isConnected){draw();announce(position<0?'Las tres fotos quedaron guardadas.':'Foto guardada. Podés continuar con la siguiente.');}
  }
  async function process(loadFile){
    if(busy||position<0)return;
    if(!approved()){announce('Confirmá el consentimiento antes de guardar.',true);return;}
    const [key,label,instruction]=positions[position];
    busy=true;
    try{
      const file=await loadFile({position:key,label,instruction});
      if(file&&host.isConnected)await save(file,key);
    }catch(error){announce(error.message||'No se pudo guardar la foto.',true);}
    finally{busy=false;}
  }
  host.onclick=async event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-initial-camera'))return process(guidedCapture);
    const key=button.dataset.initialView;
    if(!key)return;
    button.disabled=true;
    try{
      const photo=await run(bucket().download(path(key)));
      if(!button.isConnected)return;
      const picture=new Image(),url=URL.createObjectURL(photo);
      picture.alt=positions.find(([position])=>position===key)[1];
      picture.src=url;
      picture.decode().catch(()=>{}).finally(()=>URL.revokeObjectURL(url));
      button.parentElement.querySelector('[data-image]').replaceChildren(picture);
    }catch(error){announce(error.message,true);}
    finally{button.disabled=false;}
  };
  host.onchange=event=>{
    if(!event.target.hasAttribute('data-initial-file'))return;
    const file=event.target.files?.[0];
    event.target.value='';
    if(file)process(()=>file);
  };
  draw();
}
