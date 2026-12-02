
import {db,esc} from './api.js';
import {config} from './config.js?v=privado1';

const root=new URL('./',import.meta.url);
const groups={plans:'Entrenamiento, alimentación y suplementación',progress:'Controles y fotos',questions:'Alumnos y cuestionarios',
  billing:'Pagos, vencimientos y renovaciones',messages:'Mensajes privados',activity:'Calendario y actividades'};
const available=()=>window.isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const decodeKey=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4)),char=>char.charCodeAt(0));
async function invoke(action,data={}){
  const {data:result,error}=await db.functions.invoke('fit-web-push',{body:{action,...data}});
  if(error){
    const response=error.context;
    const note=response instanceof Response?(await response.json().catch(()=>null))?.error:null;
    throw new Error(note||'No se pudo conectar con los avisos.');
  }
  return result;
}
const fetchRegistration=()=>navigator.serviceWorker.getRegistration(root.href);
const register=async()=>{
  await navigator.serviceWorker.register(new URL('sw.js',root).href,{scope:root.pathname});
  return navigator.serviceWorker.ready;
};
export function pushMarkup(){
  if(!config.webPush)return '<section class="push-options"><h3>Avisos dentro de FEDE FIT</h3>'+
    '<p>Podés consultar tus avisos en esta sección. Los avisos del dispositivo todavía no están habilitados.</p></section>';
  return '<section class="push-options" aria-label="Notificaciones del dispositivo">'+
    '<h3>Notificaciones en este dispositivo</h3>'+
    '<p>Recibí un aviso aunque la plataforma esté cerrada. En iPhone o iPad, abrí Safari, tocá Compartir, elegí Agregar a inicio y activá los avisos desde la app instalada.</p>'+
    '<fieldset><legend>Avisos que querés recibir</legend>'+Object.entries(groups).map(([key,text])=>
      '<label><input type="checkbox" value="'+esc(key)+'" checked> '+esc(text)+'</label>').join('')+'</fieldset>'+
    '<div class="actions"><button type="button" data-push-activate class="primary">Activar notificaciones</button>'+
    '<button type="button" data-push-save hidden>Guardar preferencias</button>'+
    '<button type="button" data-push-test hidden>Enviar notificación de prueba</button>'+
    '<button type="button" data-push-disable hidden>Desactivar en este dispositivo</button></div><p data-push-status role="status"></p></section>';
}
export async function stopLocalPush(){
  if(!config.webPush||!available())return;
  const registration=await fetchRegistration();
  const subscription=await registration?.pushManager.getSubscription();
  if(!subscription)return;
  if(await subscription.unsubscribe())void invoke('unsubscribe',{endpoint:subscription.endpoint}).catch(()=>{});
}
export function connectPush(host){
  if(!config.webPush)return;
  const box=host.querySelector('.push-options');
  if(!box)return;
  const activate=box.querySelector('[data-push-activate]'),save=box.querySelector('[data-push-save]'),
    test=box.querySelector('[data-push-test]'),disable=box.querySelector('[data-push-disable]'),status=box.querySelector('[data-push-status]');
  const categories=[...box.querySelectorAll('fieldset input')];
  let subscription,working=false;
  const message=(text,error=false)=>{
    if(!box.isConnected)return;
    status.textContent=text;status.classList.toggle('error',error);
  };
  const current=enabled=>{
    activate.hidden=enabled;save.hidden=!enabled;test.hidden=!enabled;disable.hidden=!enabled;
  };
  const values=()=>categories.filter(input=>input.checked).map(input=>input.value);
  const saveDevice=()=>invoke('subscribe',{endpoint:subscription.endpoint,subscription:subscription.toJSON(),categories:values()});
  const action=fn=>async()=>{
    if(working)return;
    working=true;
    try{await fn();}catch(error){message(error.message,true);}finally{working=false;}
  };
  if(!available()){
    activate.disabled=true;message('Este navegador no admite avisos en esta vista. En iPhone o iPad abrí la app desde la pantalla de inicio.');return;
  }
  activate.onclick=action(async()=>{
    const allowed=await Notification.requestPermission();
    if(allowed!=='granted')throw new Error('El permiso quedó desactivado. Podés cambiarlo en la configuración de este navegador.');
    const registration=await register();
    const {publicKey}=await invoke('config');
    subscription=await registration.pushManager.getSubscription()||
      await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(publicKey)});
    await saveDevice();current(true);message('Avisos activados en este dispositivo.');
  });
  save.onclick=action(async()=>{
    await saveDevice();message('Preferencias guardadas para este dispositivo.');
  });
  test.onclick=action(async()=>{
    await invoke('test',{endpoint:subscription.endpoint});
    message('Notificación de prueba entregada al servicio del dispositivo.');
  });
  disable.onclick=action(async()=>{
    await invoke('unsubscribe',{endpoint:subscription.endpoint});
    await subscription.unsubscribe();subscription=null;current(false);
    message('Avisos desactivados en este dispositivo.');
  });
  fetchRegistration().then(registration=>registration?.pushManager.getSubscription()).then(async existing=>{
    if(!existing||!box.isConnected)return;
    subscription=existing;
    const preferences=await invoke('preferences',{endpoint:existing.endpoint});
    if(!preferences?.categories)return;
    for(const item of categories)item.checked=preferences.categories.includes(item.value);
    current(true);
  }).catch(error=>message(error.message,true));
}
