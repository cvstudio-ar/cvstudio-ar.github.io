import { adminPage, publicPage } from './views.js';
import { current, url } from './domain.js';
import { activeUser, browserHref, contact, dynamicRoutes, mediaPath, readPage, recordMetric, signIn } from './browser-demo.js';

const base=document.body.dataset.base;
const query=new URLSearchParams(location.search);
const pathname=location.pathname.slice(base.length).replace(/index\.html$/,'');
const [section]=pathname.split('/');
const id=query.get('id');
const route=dynamicRoutes.includes(section) && /^[a-z0-9-]{1,160}$/i.test(id || '') ? section+'/'+id+'/' : pathname;
const admin=route==='admin/';
function displayError(message){
 const notice=document.createElement('p');
 notice.className='error';
 notice.setAttribute('role','alert');
 notice.textContent=message;
 const form=document.querySelector('.login-form, .contact-form');
 if(form){
  form.querySelector('[role=alert]')?.remove();
  form.prepend(notice);
 } else document.body.prepend(notice);
}
function redirectCampaign(state){
 const campaign=state.records.ads.find(v=>v.id===id);
 const sponsor=state.records.sponsors.find(v=>v.id===campaign?.sponsor);
 if(current(campaign) && current(sponsor)){
  recordMetric(state,'click',campaign.id);
  return url(campaign.link || sponsor.link) || base+'publicidad/';
 }
 return base+'publicidad/';
}
try {
 const output=await readPage(state=>{
  if(section==='campana') return {to:redirectCampaign(state)};
  const user=activeUser(state);
  const showDraft=query.get('diseno')==='previo' && user?.role==='Administrador';
  const design=(showDraft && state.draft) || state.records.design[0] || {};
  const context={base,route,query,user,design,browser:true,demo:true,indexable:false,origin:location.origin,
   settings:state.records.settings[0] || {name:'MG Deportivo'},socials:state.records.socials[0] || {},
   state:state.records,challenge:'',href:path=>browserHref(base,path),resolveMedia:id=>mediaPath(id,state.files),
   record:(type,item)=>recordMetric(state,type,item),
   reads:item=>state.metrics.filter(v=>v.type==='article' && v.item===item).reduce((total,v)=>total+v.count,0)};
  const page=admin?adminPage(context):publicPage(context);
  if(!admin && section!=='vista-previa' && page.status===200) recordMetric(state,'visit',route || '/');
  return page;
 });
 if(output.to) location.replace(output.to);
 else {
  const page=new DOMParser().parseFromString(output.html,'text/html');
  document.title=page.title;
  document.documentElement.setAttribute('style',page.documentElement.getAttribute('style') || '');
  for(const key of ['link[rel=canonical]','link[rel=icon]','meta[name=description]']){
   const replacement=page.head.querySelector(key);
   const previous=document.head.querySelector(key);
   if(replacement && previous) previous.replaceWith(replacement);
  }
  document.body.className=page.body.className;
  document.body.innerHTML=page.body.innerHTML;
  if((pathname==='' || admin) && location.pathname===base+pathname+'index.html'){
   history.replaceState(history.state,'',base+pathname+location.search+location.hash);
  }
  if(admin){
   const form=document.querySelector('.login-form');
   form?.addEventListener('submit',async event=>{
    event.preventDefault();
    const data=new FormData(form);
    try{
     if(await signIn(data.get('username'),data.get('password'))) location.replace(base+'admin/');
     else displayError('Revisá las credenciales de demostración.');
    }catch(error){displayError(error.message);}
   });
   await import('./admin.js');
  } else {
   const form=document.querySelector('.contact-form');
   if(form){
    const description=document.createElement('p');
    description.className='muted';
    description.textContent='Consulta de prueba. Usá datos ficticios. El mensaje queda guardado en este navegador.';
    form.prepend(description);
    form.addEventListener('submit',async event=>{
     event.preventDefault();
     try{
      await contact(Object.fromEntries(new FormData(form)));
      location.replace(base+(section==='publicidad'?'publicidad/':'contacto/')+'?enviado=1');
     }catch(error){displayError(error.message);}
    });
   }
   await import('./public.js');
  }
 }
} catch(error){displayError(error.message);}
