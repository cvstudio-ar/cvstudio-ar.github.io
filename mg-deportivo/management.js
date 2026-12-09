import { modules } from './schema.js';
import { sanitizeRich, slugify, url, youtube } from './domain.js';

export function bad(message,status=400){ throw Object.assign(new Error(message),{status}); }
const editorial=['articles','categories','authors','streams','interviews','videos','albums','assets'];
const commercial=['ads','sponsors','inquiries'];
export function can(user,kind){
 if(!user) return false;
 if(user.role==='Administrador') return Object.hasOwn(modules,kind);
 if(user.role==='Editor') return editorial.includes(kind);
 if(user.role==='Gestor comercial') return commercial.includes(kind);
 return ['Periodista','Colaborador'].includes(user.role) && ['articles','assets'].includes(kind);
}
export function ownOnly(user){return ['Periodista','Colaborador'].includes(user?.role);}
export function cleanForClient(row){
 const { hash, ...view }=row;
 return view;
}
export function createManagement(store){
 const {get,put,remove,values,passwordHash,transaction,log}=store;
 function publicUploadRef(scope,key){
  if(/^asset:(portada|portada-movil|montaje|logo|futbol|futsal|basquet|voley|hockey)\.webp$/.test(key || '')) return 'image/webp';
  if(key==='asset:presentacion.mp4') return 'video/mp4';
  if(!/^media:[0-9a-f-]{36}$/.test(key || '')) return '';
  return store.uploadMime(scope,key.slice(6));
 }
 const validDate=value=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) && Number.isFinite(Date.parse(value+'-03:00')) &&
  new Date(Date.parse(value+'Z')).toISOString().slice(0,16)===value;
 function normalize(scope,kind,body,previous={}){
  const spec=modules[kind], next={};
  if(!body || typeof body!=='object' || Array.isArray(body)) bad('Formulario inválido.');
  for(const field of spec.fields){
   const {key,label,type}=field;
   let value=body[key] ?? field.default ?? '';
   if(type==='bool'){
    next[key]=typeof body[key]==='boolean'?body[key]:Boolean(field.default);
    continue;
   }
   if(type==='ref' || type==='refs'){
    const selected=type==='refs'?value || []:value?[value]:[];
    if(!Array.isArray(selected)||selected.length>200||selected.some(id=>typeof id!=='string'||!get(scope,field.collection,id))) bad(label+' contiene una opción inválida.');
    if(field.required && !selected.length) bad('Completá '+label+'.');
    next[key]=type==='refs'?[...new Set(selected)]:selected[0] || '';
    continue;
   }
   if(type==='number' || type==='score'){
    if(value===''){ next[key]=null; continue; }
    if(!['number','string'].includes(typeof value) || !Number.isSafeInteger(Number(value)) || Math.abs(Number(value))>100000 || (type==='score' && Number(value)<0)) bad(label+' fuera de rango.');
    next[key]=Number(value);
    continue;
   }
   if(type==='photos'){
    if(value==='') value=[];
    if(!Array.isArray(value) || value.length>100) bad('El álbum admite hasta 100 fotos.');
    next[key]=value.map(v=>{
     if(!v || !publicUploadRef(scope,v.image).startsWith('image/')) bad('Fotografía inválida.');
     return {image:v.image,caption:String(v.caption || '').slice(0,250),credit:String(v.credit || '').slice(0,250)};
    });
    continue;
   }
   if(typeof value!=='string') bad(label+' es inválido.');
   value=value.trim();
   if(!value && field.required) bad('Completá '+label+'.');
   const max=type==='rich'?45000:type==='textarea'?5000:1000;
   if(value.length>max) bad(label+' supera el largo permitido.');
   if(value){
    switch(type){
     case 'select': if(!field.options.includes(value)) bad(label+' contiene una opción inválida.'); break;
     case 'date': if(!validDate(value)) bad('Fecha inválida en '+label+'.'); break;
     case 'url': value=url(value); if(!value || (key==='video'&&!youtube(value))) bad('Ingresá un enlace válido en '+label+'.'); break;
     case 'email': if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length>250) bad('Ingresá un correo válido.'); break;
     case 'color': if(!/^#[0-9a-f]{6}$/i.test(value)) bad('Color inválido.'); break;
     case 'rich': value=sanitizeRich(value); break;
     case 'image': case 'media': case 'mediaVideo': {
      const mime=publicUploadRef(scope,value);
      if(!mime || (type==='image'&&!mime.startsWith('image/')) || (type==='mediaVideo'&&!mime.startsWith('video/'))) bad('Archivo inválido en '+label+'.');
      break;
     }
    }
   }
   if(type!=='password') next[key]=value;
  }
  if(next.start && next.end && next.start>=next.end) bad('La fecha de fin debe ser posterior a la de inicio.');
  if(kind==='articles'){
   next.status ||= 'Borrador';
   const base=slugify(next.slug || next.title).slice(0,150) || 'noticia';
   const used=new Set(values(scope,kind).filter(v=>v.id!==previous.id).map(v=>v.slug));
   let suffix=2;
   next.slug=base;
   while(used.has(next.slug)) next.slug=base+'-'+suffix++;
  }
  if(['categories','sports'].includes(kind)){
   next.slug=slugify(next.slug || next.title);
   if(!next.slug || values(scope,kind).some(v=>v.id!==previous.id && v.slug===next.slug)) bad('La URL amigable debe ser única.');
   if(next.route && (next.route.includes('..') || !/^[a-z0-9/-]+\/$/.test(next.route) || next.route.startsWith('/') || next.route.includes('//'))) bad('Usá una ruta interna, por ejemplo noticias/.');
   if(kind==='categories' && previous.route==='' && !next.route) next.route='';
   else if(kind==='categories' && !next.route) delete next.route;
  }
  if(kind==='matches'){
   const league=get(scope,'leagues',next.league);
   if(next.home===next.away || !league.teams?.includes(next.home) || !league.teams?.includes(next.away)) bad('Elegí dos equipos distintos que formen parte de la competencia.');
   if(!next.status) bad('Elegí el estado del encuentro.');
   if(['Finalizado','En juego'].includes(next.status) && (next.homeScore==null || next.awayScore==null)) bad('Completá ambos marcadores.');
  }
  if(kind==='adjustments' && !get(scope,'leagues',next.league)?.teams?.includes(next.team)) bad('El equipo debe participar en la competencia.');
  if(kind==='leagues' && new Set(next.teams.map(id=>get(scope,'teams',id).discipline).filter(Boolean)).size>1) bad('La competencia debe agrupar equipos de la misma disciplina.');
  if(kind==='leagues' && previous.id && values(scope,'matches').some(v=>v.league===previous.id &&
    (!next.teams.includes(v.home) || !next.teams.includes(v.away)))) bad('Hay partidos cargados con equipos que quitaste de la competencia.');
  if(kind==='streams' && (!next.status || (next.status==='En vivo' && !next.video))) bad('Elegí un estado y agregá el enlace de YouTube para marcar la transmisión en vivo.');
  if(kind==='ads' && !next.placement) bad('Seleccioná una ubicación.');
  if(kind==='socials' && next.whatsapp && !/^\+?[1-9][\d -]{7,19}$/.test(next.whatsapp)) bad('Ingresá WhatsApp con código internacional.');
  return next;
 }
 function ensureLastAdmin(scope,previous,next){
  if(scope==='public' && previous?.role==='Administrador' && previous.visible!==false &&
   (!next || next.role!=='Administrador' || next.visible===false) &&
   !values(scope,'users').some(v=>v.id!==previous.id && v.role==='Administrador' && v.visible!==false)) bad('Debe quedar al menos un administrador activo.');
 }
 function detachReferences(scope,kind,id){
  for(const [collection,spec] of Object.entries(modules)){
   const references=spec.fields.filter(field=>field.collection===kind);
   if(!references.length) continue;
   for(const row of values(scope,collection)){
    for(const field of references){
     const value=row[field.key];
     if(field.type==='refs' && value?.includes(id)){
      row[field.key]=value.filter(item=>item!==id);
      put(scope,collection,row);
     } else if(value===id){
      if(field.required) bad('Hay registros de «'+spec.label+'» que necesitan este registro.');
      row[field.key]='';
      if(kind==='sports' && collection==='categories' && row.route?.startsWith('disciplina/')) delete row.route;
      put(scope,collection,row);
     }
    }
   }
  }
 }
 function update(scope,user,kind,id,body,action){
  if(!can(user,kind)) bad('Tu perfil no tiene acceso a este módulo.',403);
  const spec=modules[kind];
  return transaction(()=>{
   const previous=id?get(scope,kind,id):undefined;
   if(kind==='sections' && !previous) bad('Solo podés editar las secciones existentes.');
   if(id && !previous && !spec.singleton) bad('El registro no existe.',404);
   if(previous && ownOnly(user) && previous.owner!==user.id) bad('Solo podés gestionar tus propios registros.',403);
   if(action==='delete'){
    if(!previous || spec.singleton || kind==='sections') bad('Este registro no puede eliminarse.');
    ensureLastAdmin(scope,previous);
    detachReferences(scope,kind,id);
    remove(scope,kind,id);
    if(kind==='assets') store.removeUnusedFile(scope,previous.image);
    log(scope,'Eliminó en '+spec.label+': '+(previous.title || previous.id));
    return null;
   }
   if(action==='duplicate'){
    if(kind!=='articles' || !previous) bad('Solo se pueden duplicar noticias.');
    body={...previous,title:previous.title+' (copia)',slug:previous.slug+'-copia',status:'Borrador',featured:false};
    id='';
   }
   const next=normalize(scope,kind,body,previous);
   next.id=spec.singleton?'main':id || crypto.randomUUID();
   next.owner=previous?.owner || user.id;
   if(kind==='articles' && ownOnly(user)){
    if(previous && ['Publicada','Programada'].includes(previous.status)) bad('Una publicación activa debe editarla la redacción.',403);
    next.status=user.role==='Colaborador'?'En revisión':'Borrador';
    next.featured=false;
   }
   if(kind==='users'){
    if(!next.role) bad('Elegí un perfil.');
    if(next.title.toLowerCase()==='demo' || values(scope,kind).some(v=>v.id!==next.id && v.title.toLowerCase()===next.title.toLowerCase())) bad('El usuario ya existe o está reservado.');
    if(body.password){
     if(body.password.length<12 || body.password.length>150) bad('La contraseña debe tener entre 12 y 150 caracteres.');
     next.hash=passwordHash(body.password);
    }else if(previous?.hash) next.hash=previous.hash;
    else bad('Ingresá una contraseña.');
    ensureLastAdmin(scope,previous,next);
    if(previous && (previous.title!==next.title || body.password)) store.revokeUserSessions(scope,previous.title);
   }
   if(kind==='inquiries' && scope!=='public') next.status ||= 'Pendiente';
   if(kind==='design' && action==='preview'){
    put(scope,'designDraft',next);
    return cleanForClient(next);
   }
   if(kind==='design') remove(scope,'designDraft','main');
   put(scope,kind,next);
   if(kind==='sports' && previous?.slug && previous.slug!==next.slug){
    for(const category of values(scope,'categories').filter(v=>v.route==='disciplina/'+previous.slug+'/')){
     put(scope,'categories',{...category,route:'disciplina/'+next.slug+'/'});
    }
   }
   log(scope,(previous && id?'Actualizó':'Creó')+' en '+spec.label+': '+(next.title || next.id));
   return cleanForClient(next);
  });
 }
 return {normalize,update};
}
