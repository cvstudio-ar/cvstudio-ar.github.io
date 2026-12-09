import { modules } from './schema.js';

import { argentinaToday } from './domain.js';
import { bad, can, ownOnly, cleanForClient, createManagement } from './management.js';

import { initialState } from './demo-model.js';
export { browserHref, dynamicRoutes } from './demo-model.js';
const scope='mg-deportivo';
const demoAccount={id:'demo',title:'demo',role:'Administrador'};
const safeLogin=/^[a-zA-Z0-9 ._@-]{1,150}$/;
let database;
function openDatabase(){
 if(database) return database;
 database=new Promise((resolve,reject)=>{
  const request=indexedDB.open('cvstudio.mg-deportivo.comercial',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('demo');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(new Error('El navegador no pudo abrir los datos de demostración.'));
 });
 return database;
}
async function transact(write,process){
 const db=await openDatabase();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('demo',write?'readwrite':'readonly');
  const table=tx.objectStore('demo');
  const request=table.get('state');
  let result;
  let failure;
  request.onsuccess=()=>{
   try{
    const state=request.result || initialState();
    result=process(state);
    if(write) table.put(state,'state');
   }catch(error){failure=error;tx.abort();}
  };
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(failure || new Error('No se pudo guardar. Revisá el espacio del navegador.'));
  tx.onerror=()=>reject(failure || new Error('No se pudo acceder a los datos de esta demo.'));
 });
}
export function recordMetric(state,type,item){
 const day=argentinaToday();
 const row=state.metrics.find(v=>v.day===day && v.type===type && v.item===item);
 if(row) row.count++;
 else state.metrics.push({type,item,day,count:1});
}
export function readPage(process){return transact(true,process);}
export function activeUser(state){
 if(state.session==='demo') return demoAccount;
 return state.records.users.find(v=>v.id===state.session && v.visible!==false);
}
async function exampleHash(password){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(password));
 return [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export async function signIn(username,password){
 username=String(username || '').trim();
 password=String(password || '');
 if(!safeLogin.test(username) || password.length>150) return false;
 const digest=await exampleHash(password);
 return transact(true,state=>{
  if(username.toLowerCase()==='demo' && password==='demo2026'){state.session='demo';return true;}
  const saved=state.records.users.find(v=>v.visible!==false && v.title.toLowerCase()===username.toLowerCase());
  if(!saved || saved.hash!==digest) return false;
  state.session=saved.id;
  return true;
 });
}
const mediaUrls=new Map();
export function mediaPath(id,files){
 if(!mediaUrls.has(id) && files[id]?.blob) mediaUrls.set(id,URL.createObjectURL(files[id].blob));
 return mediaUrls.get(id) || '';
}
function facade(state){
 const values=(_,kind)=>kind==='designDraft'?(state.draft?[state.draft]:[]):state.records[kind] || [];
 const get=(_,kind,id)=>values(scope,kind).find(v=>v.id===id);
 const put=(_,kind,row)=>{
  if(kind==='designDraft'){state.draft=row;return;}
  const rows=state.records[kind];
  const index=rows.findIndex(v=>v.id===row.id);
  if(index<0) rows.push(row); else rows[index]=row;
 };
 return {
  values,get,put,
  remove:(_,kind,id)=>{
   if(kind==='designDraft') state.draft=null;
   else state.records[kind]=values(scope,kind).filter(v=>v.id!==id);
  },
  transaction:fn=>fn(),
  log:(_,message)=>{state.activity.unshift({message,date:Date.now()});state.activity.length=Math.min(12,state.activity.length);},
  passwordHash:value=>value,
  uploadMime:(_,id)=>state.files[id]?.blob.type || '',
  removeUnusedFile:(_,value)=>{
   if(!value?.startsWith('media:') || JSON.stringify([state.records,state.draft]).includes(JSON.stringify(value))) return;
   delete state.files[value.slice(6)];
  },
  revokeUserSessions:(_,username)=>{
   if(activeUser(state)?.title===username) state.session=null;
  }
 };
}
export async function contact(form){
 return transact(true,state=>{
  const store=facade(state);
  const record=createManagement(store).normalize(scope,'inquiries',{...form,status:'Pendiente'});
  store.put(scope,'inquiries',{...record,id:crypto.randomUUID()});
  store.log(scope,'Recibió una consulta comercial de prueba');
 });
}
function panel(state,user){
 const allowed=Object.keys(modules).filter(k=>can(user,k));
 const dependencies=new Set(allowed.flatMap(k=>modules[k].fields.map(f=>f.collection).filter(Boolean)));
 const records={};
 for(const [kind,list] of Object.entries(state.records)){
  if(!allowed.includes(kind) && !dependencies.has(kind)) continue;
  records[kind]=list.filter(v=>!ownOnly(user) || !['articles','assets'].includes(kind) || v.owner===user.id).map(cleanForClient);
 }
 const metrics=['Administrador','Gestor comercial'].includes(user.role)?state.metrics:[];
 return {records,metrics,demo:true,user:cleanForClient(user),activity:user.role==='Administrador'?state.activity:[],
  modules:Object.fromEntries(allowed.map(key=>[key,modules[key]]))};
}
function dataUrl(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result).split(',')[1]);
  reader.onerror=()=>reject(reader.error);
  reader.readAsDataURL(blob);
 });
}
export async function downloadBackup(){
 const state=await transact(false,state=>{
  if(activeUser(state)?.role!=='Administrador') bad('Permiso insuficiente.',403);
  return state;
 });
 const assets=await Promise.all(Object.entries(state.files).map(async([id,{blob}])=>({id,mime:blob.type,bytes:await dataUrl(blob)})));
 const records={...state.records,users:state.records.users.map(cleanForClient)};
 const file=new Blob([JSON.stringify({schema:1,records,assets,metrics:state.metrics},null,2)],{type:'application/json'});
 const href=URL.createObjectURL(file);
 const link=Object.assign(document.createElement('a'),{href,download:'mg-deportivo-demo.json'});
 link.click();
 setTimeout(()=>URL.revokeObjectURL(href),1000);
}
function upload(state,user,data){
 if(!['assets','ads','design'].some(kind=>can(user,kind))) bad('Permiso insuficiente.',403);
 const mime=data.blob?.type;
 if(!['image/webp','image/jpeg','image/png','video/mp4'].includes(mime)) bad('Seleccioná una imagen o un MP4.');
 const size=Object.values(state.files).reduce((sum,v)=>sum+v.blob.size,0);
 if(data.blob.size>12*1024*1024 || size+data.blob.size>60*1024*1024) bad('Se alcanzó el límite de archivos de la demo.');
 const id=crypto.randomUUID();
 const row={id,title:String(data.name || 'Archivo').slice(0,160),image:'media:'+id,mime,owner:user.id};
 state.files[id]={blob:data.blob};
 state.records.assets.push(row);
 facade(state).log(scope,'Cargó '+row.title);
 return {...row,preview:mediaPath(id,state.files)};
}
export async function demoRequest(route,data){
 const kind=route.startsWith('registro/')?route.slice(9):'';
 if(kind==='users' && data?.values?.password){
  if(data.values.password.length<12 || data.values.password.length>150) bad('La contraseña de prueba debe tener entre 12 y 150 caracteres.');
  data={...data,values:{...data.values,password:await exampleHash(data.values.password)}};
 }
 return transact(route!=='panel',state=>{
  const user=activeUser(state);
  if(!user) bad('Ingresá al panel.',401);
  if(route==='panel'){
   const result=panel(state,user);
   for(const asset of result.records.assets || []) asset.preview=mediaPath(asset.id,state.files);
   result.media=Object.fromEntries(Object.keys(state.files).map(id=>[id,mediaPath(id,state.files)]));
   return result;
  }
  if(route==='logout'){state.session=null;return {ok:true};}
  if(route==='reset'){
   if(user.id!=='demo') bad('Permiso insuficiente.',403);
   Object.assign(state,initialState(),{session:'demo'});
   return {ok:true};
  }
  if(route==='upload') return upload(state,user,data);
  if(kind && ['save','delete','duplicate','preview'].includes(data?.action)){
   const row=createManagement(facade(state)).update(scope,user,kind,data.id,data.values,data.action);
   return {row};
  }
  bad('Acción de la demo inválida.',404);
 });
}
