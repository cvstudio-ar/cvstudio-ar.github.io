
const outlines={
  frente:'M61 30c0-13 8-23 19-23s19 10 19 23-8 22-19 22-19-9-19-22Z M69 52v10l-20 9-10 12-15 71 10 4 19-62 4 42-6 36 6 66h14l9-62 9 62h14l6-66-6-36 4-42 19 62 10-4-15-71-10-12-20-9V52',
  dorso:'M61 30c0-13 8-23 19-23s19 10 19 23-8 22-19 22-19-9-19-22Z M69 52v10l-20 9-10 12-15 71 10 4 19-62 4 42-6 36 6 66h14l9-62 9 62h14l6-66-6-36 4-42 19 62 10-4-15-71-10-12-20-9V52 M80 73v61',
  perfil:'M92 46c-6 8-18 4-23-3-7-9-6-24 0-31 8-10 22-8 29 1l4 14 6 8-8 4-2 9-8 4v13l12 11 45 9v12l-54-1 2 40 10 39-3 64H88l-7-61-3 61H64l-6-68 6-36 1-52 6-18v-9',
};
const mirrored=path=>'<g transform="translate(160) scale(-1 1)"><path d="'+path+'"/></g>';
const template=position=>{
  const path=outlines[position]||outlines.perfil;
  return '<svg class="camera-guide" viewBox="0 0 160 250" fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid meet">'+
    '<path class="camera-mark" d="M7 34V7h27m92 0h27v27M7 216v27h27m92 0h27v-27"/>'+
    (position==='costado'?mirrored(path):'<path d="'+path+'"/>')+'</svg><span class="camera-counter" role="status"></span>';
};

export function guidedCapture({position,label,instruction}){
  const dialog=document.createElement('dialog');
  dialog.className='guided-camera';
  dialog.setAttribute('aria-label','Cámara guiada · '+label);
  dialog.innerHTML='<h2></h2><p class="camera-instruction"></p><div class="camera-view">'+
    '<video playsinline muted></video><img hidden alt="Vista previa de la foto">'+template(position)+'</div>'+
    '<div class="grid camera-controls"><label>Cámara<select name="facing"><option value="environment">Trasera</option>'+
    '<option value="user">Frontal</option></select></label><label>Temporizador<select name="timer"><option value="3">3 segundos</option>'+
    '<option value="5">5 segundos</option><option value="10">10 segundos</option></select></label></div>'+
    '<p class="muted" data-camera-status role="status"></p><div class="actions"><button type="button" data-start class="primary">Activar cámara</button>'+
    '<button type="button" data-shot hidden>Capturar</button><button type="button" data-repeat hidden>Repetir foto</button>'+
    '<button type="button" data-confirm hidden class="primary">Confirmar foto</button><button type="button" data-exit>Cerrar</button></div>';
  dialog.querySelector('h2').textContent=label;
  dialog.querySelector('.camera-instruction').textContent=instruction;
  const video=dialog.querySelector('video'), preview=dialog.querySelector('img'), guide=dialog.querySelector('svg');
  const timer=dialog.querySelector('[name="timer"]'), facing=dialog.querySelector('[name="facing"]');
  const count=dialog.querySelector('.camera-counter'), status=dialog.querySelector('[data-camera-status]');
  const [start,shot,repeat,confirm]=['start','shot','repeat','confirm'].map(key=>dialog.querySelector('[data-'+key+']'));
  let stream,file,url,clock,closed=false,revision=0;
  function release(){
    stream?.getTracks().forEach(track=>track.stop());
    video.srcObject=null;stream=null;
  }
  function clearCountdown(){
    clearInterval(clock);clock=null;count.textContent='';
  }
  function liveView(){
    file=null;
    if(url)URL.revokeObjectURL(url);
    url=null;preview.hidden=true;video.hidden=false;guide.removeAttribute('hidden');
    repeat.hidden=true;confirm.hidden=true;
  }
  async function activate(){
    const version=++revision;
    clearCountdown();release();liveView();
    shot.hidden=true;shot.disabled=false;start.disabled=true;
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error();
      const source=await navigator.mediaDevices.getUserMedia({
        video:{facingMode:{ideal:facing.value},width:{ideal:1280},height:{ideal:1600}},audio:false,
      });
      if(closed||version!==revision){source.getTracks().forEach(track=>track.stop());return;}
      stream=source;video.srcObject=stream;await video.play();
      shot.hidden=false;start.hidden=true;status.textContent='';
    }catch{
      if(closed||version!==revision)return;
      release();start.hidden=false;
      status.textContent='No pudimos abrir la cámara. Revisá el permiso o elegí una imagen de la galería.';
    }finally{if(!closed&&version===revision)start.disabled=false;}
  }
  function take(){
    clearCountdown();
    if(!stream||!video.videoWidth){status.textContent='Esperá a que la cámara esté lista.';return;}
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));
    canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
    canvas.getContext('2d',{alpha:false}).drawImage(video,0,0,canvas.width,canvas.height);
    const version=revision;
    canvas.toBlob(blob=>{
      if(closed||version!==revision)return;
      if(!blob){shot.disabled=false;status.textContent='No pudimos capturar la foto.';return;}
      file=new File([blob],position+'.jpg',{type:'image/jpeg'});
      url=URL.createObjectURL(blob);
      preview.src=url;preview.hidden=false;video.hidden=true;guide.setAttribute('hidden','');
      shot.hidden=true;repeat.hidden=false;confirm.hidden=false;status.textContent='Revisá el encuadre antes de confirmar.';
      release();
    },'image/jpeg',.84);
  }
  return new Promise(resolve=>{
    document.body.append(dialog);
    dialog.showModal();
    start.onclick=activate;
    facing.onchange=()=>{if(stream||start.disabled)activate();};
    repeat.onclick=()=>{shot.disabled=false;activate();};
    shot.onclick=()=>{
      shot.disabled=true;
      let left=Number(timer.value);count.textContent=left;
      clock=setInterval(()=>{if(--left>0)count.textContent=left;else take();},1000);
    };
    confirm.onclick=()=>dialog.close('confirm');
    dialog.querySelector('[data-exit]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{
      closed=true;clearCountdown();release();
      if(url)URL.revokeObjectURL(url);
      dialog.remove();
      resolve(dialog.returnValue==='confirm'?file:null);
    },{once:true});
  });
}
