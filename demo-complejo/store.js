import {content,palette,photos} from './content.js?v=3';
const key='cvstudio.el-quincho.demo.v1';
const oldEventImages={e1:'quincho',e2:'parrilla',e3:'terraza',e4:'entrada',e5:'parque',e6:'piscina'};
export const bookingLabels={pending:'Pendiente',confirmed:'Confirmada',cancelled:'Cancelada'};
export const dateKey=value=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format(value||new Date());
export const dateUTC=s=>new Date(s+'T12:00:00Z');
export const offset=(day,n)=>{const x=dateUTC(day);x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
const es=new Intl.DateTimeFormat('es-AR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
export const niceDate=day=>es.format(dateUTC(day));
export const monthName=day=>new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric',timeZone:'UTC'}).format(dateUTC(day));
export const money=n=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',minimumFractionDigits:0,maximumFractionDigits:2}).format(n);
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const clean=value=>String(value??'').trim();
export const visible=rows=>rows.filter(row=>row.visible);
export const photoBase=new URL('./assets/',import.meta.url);
export function asset(id,state,small=false){
 if(Object.hasOwn(photos,id))return new URL(id+(small?'-small':'')+'.webp',photoBase).href;
 const value=state?.uploads?.[id]?.data;
 return typeof value==='string'&&/^data:image\/(?:webp|jpeg|png);base64,/.test(value)?value:'';
}
export const phoneDigits=s=>String(s||'').replace(/\D/g,'');
export function external(v){
 if(!v)return '';
 try{const url=new URL(v);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
export const whatsapp=(site,message)=>phoneDigits(site.contact.whatsapp).length>=8?'https://wa.me/'+phoneDigits(site.contact.whatsapp)+'?text='+encodeURIComponent(message):'';
function makeDemo(){
 const today=dateKey();
 const demo=(n,name,type,state)=>({id:'demo-'+n,name,phone:'',email:'',date:offset(today,n),time:'19:00',
  type,guests:24,comments:'',total:0,deposit:0,notes:'Registro ficticio de la demo.',state,created:today});
 return {site:structuredClone(content),eventArtVersion:1,uploads:{},blocked:{[offset(today,9)]:'Mantenimiento demo',[offset(today,17)]:'Fecha bloqueada demo'},
  bookings:[demo(5,'Celebración de ejemplo','Cumpleaños','confirmed'),demo(14,'Encuentro de ejemplo','Reuniones familiares','confirmed'),
   {...demo(7,'Consulta de ejemplo','Aniversarios','pending'),phone:'00000000',email:'consulta@example.com'}]};
}
export function read(){
 try{
  const current=JSON.parse(localStorage.getItem(key));
  if(current?.site&&Array.isArray(current.bookings)){
   current.site.colors=normalizeColors(current.site.colors);
   if(!current.eventArtVersion&&Array.isArray(current.site.events)){
    for(const event of content.events){
     const saved=current.site.events.find(row=>row.id===event.id);
     if(saved?.image===oldEventImages[event.id])saved.image=event.image;
    }
    current.eventArtVersion=1;
   }
   return current;
  }
 }catch{}
 return makeDemo();
}
const isColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
function normalizeColors(saved={}){
 const colors={...palette};
 for(const key of Object.keys(colors))if(isColor(saved?.[key]))colors[key]=saved[key];
 if(!isColor(saved?.graphite)){
  if(colors.ink.toLowerCase()==='#151714')colors.ink=palette.ink;
  if(isColor(saved?.olive)&&saved.olive.toLowerCase()!=='#30382b')colors.graphite=saved.olive;
 }
 const detail=saved?.detail??saved?.leaf;
 if(isColor(detail)&&(isColor(saved?.detail)||detail.toLowerCase()!=='#747d61'))colors.detail=detail;
 return colors;
}
export async function change(operation){
 const apply=()=>{
  const state=read();const result=operation(state);
  try{localStorage.setItem(key,JSON.stringify(state));}
  catch(error){throw new Error(error.name==='QuotaExceededError'?'Se agotó el almacenamiento del navegador. Eliminá archivos sin uso y volvé a probar.':'El navegador no permite guardar los cambios.');}
  return result;
 };
 return navigator.locks?.request?navigator.locks.request(key,apply):apply();
}
export function watch(callback){window.addEventListener('storage',e=>{if(e.key===key)callback();});}
export function availability(state,day){
 if(day<dateKey())return 'past';
 if(Object.hasOwn(state.blocked,day))return 'blocked';
 if(state.bookings.some(row=>row.date===day&&row.state==='confirmed'))return 'confirmed';
 return 'free';
}
const validDate=day=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(+dateUTC(day))&&dateUTC(day).toISOString().startsWith(day);
export function saveBooking(state,input,id='',publicRequest=false){
 const before=state.bookings.find(row=>row.id===id);
 if(id&&!before)throw new Error('La reserva ya no está disponible.');
 const value={id:id||crypto.randomUUID(),created:before?.created||dateKey(),state:publicRequest?'pending':input.state};
 for(const field of ['name','phone','email','date','time','type','comments','notes'])value[field]=clean(input[field]);
 if(!Object.hasOwn(bookingLabels,value.state))throw new Error('Elegí un estado válido.');
 value.guests=Number(input.guests);
 value.total=publicRequest?0:Number(input.total||0);
 value.deposit=publicRequest?0:Number(input.deposit||0);
 if(!value.name||value.name.length>100||!value.type||value.type.length>100)throw new Error('Completá el nombre y el tipo de evento.');
 if(!validDate(value.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time))throw new Error('Indicá una fecha y un horario válidos.');
 if((!Number.isInteger(value.guests)||value.guests<1||value.guests>state.site.capacity)&&before?.guests!==value.guests)
  throw new Error('La cantidad de invitados debe ser de 1 a '+state.site.capacity+'.');
 if(!Number.isFinite(value.total)||!Number.isFinite(value.deposit)||value.deposit<0||value.total>999999999||value.deposit>value.total)
  throw new Error('La seña debe estar entre cero y el importe total.');
 if(publicRequest){
  if(phoneDigits(value.phone).length<8||!/^\S+@\S+\.\S+$/.test(value.email))throw new Error('Revisá el correo y el teléfono.');
  if(value.date>offset(dateKey(),366)||availability(state,value.date)!=='free')throw new Error('Esa fecha ya no está disponible. Elegí otra.');
  if(state.bookings.some(row=>row.date===value.date&&row.state==='pending'&&row.email.toLowerCase()===value.email.toLowerCase()))
   throw new Error('Ya existe una solicitud pendiente con ese correo para esta fecha.');
  value.notes='';
 }
 if(value.state==='confirmed'&&value.date<dateKey()&&(!before||before.date!==value.date||before.state!=='confirmed'))
  throw new Error('Elegí una fecha futura para confirmar la reserva.');
 if(value.state==='confirmed'&&(Object.hasOwn(state.blocked,value.date)||state.bookings.some(row=>row.id!==id&&row.date===value.date&&row.state==='confirmed')))
  throw new Error('Esa fecha está bloqueada o ya tiene una reserva confirmada.');
 const index=state.bookings.findIndex(row=>row.id===id);
 if(index>=0)state.bookings[index]=value;
 else state.bookings.push(value);
 return value;
}
export function setDay(state,day,blocked,note){
 if(!validDate(day)||day<dateKey())throw new Error('Elegí una fecha de hoy en adelante.');
 if(blocked&&state.bookings.some(row=>row.date===day&&row.state==='confirmed'))
  throw new Error('Para bloquear esa fecha, primero reprogramá o cancelá la reserva confirmada.');
 if(blocked)state.blocked[day]=clean(note).slice(0,180);
 else delete state.blocked[day];
}
export function calendarMonth(day){
 const first=day.slice(0,7)+'-01', t=dateUTC(first);
 const start=(t.getUTCDay()+6)%7;
 const count=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate();
 return {start,days:Array.from({length:count},(_,i)=>offset(first,i))};
}
export function moveMonth(day,n){
 const date=dateUTC(day.slice(0,7)+'-01');date.setUTCMonth(date.getUTCMonth()+n);return date.toISOString().slice(0,10);
}
export function theme(site){
 for(const [name,value] of Object.entries(site.colors)){
  if(isColor(value))document.documentElement.style.setProperty('--'+name,value);
 }
 if(!site.colors.detail)document.documentElement.style.removeProperty('--detail');
}
export async function compress(file){
 if(!/^image\/(webp|png|jpeg)$/.test(file.type)||file.size>15*1024*1024)throw new Error('Elegí una foto WebP, JPG o PNG de hasta 15 MB.');
 const src=URL.createObjectURL(file),img=new Image();
 try{img.src=src;await img.decode();const scale=Math.min(1,1500/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement('canvas');canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  let data=canvas.toDataURL('image/webp',.8);
  if(data.length>450000)data=canvas.toDataURL('image/webp',.65);
  if(data.length>650000)throw new Error('La foto todavía es demasiado grande. Elegí una versión de menor tamaño.');
  return data;
 }finally{URL.revokeObjectURL(src);}
}
