import {palette,photos} from '../content.js?v=3';
import {asset,availability,bookingLabels,calendarMonth,change,clean,compress,dateKey,esc,external,money,monthName,moveMonth,
  niceDate,offset,read,saveBooking,setDay,theme,watch} from '../store.js?v=3';

const panel=document.querySelector('#panel'),dialog=document.querySelector('#record');
const session='cvstudio.el-quincho.gestion.v1';
const demoAccess={user:'demo',password:'Demo2026'};
const menu={home:'Resumen',calendar:'Calendario',bookings:'Reservas',content:'Contenido',gallery:'Galería',spaces:'Instalaciones',
 events:'Tipos de eventos',pricing:'Precios',faq:'Preguntas frecuentes',settings:'Configuración'};
const labels={free:'Disponible',blocked:'Bloqueada',confirmed:'Reservada',past:'Pasada'};
const sections={gallery:'fotografía',spaces:'instalación',events:'tipo de evento',pricing:'tarifa',faq:'pregunta frecuente'};
const heroFields={heroTitle:'Título principal',heroText:'Descripción de portada',explore:'Botón para descubrir el espacio',reserve:'Botón de disponibilidad',
 introTitle:'Título de presentación',introText:'Descripción de presentación',spacesTitle:'Título de instalaciones',galleryTitle:'Título de galería',
 eventsTitle:'Título de eventos',bookingTitle:'Título de disponibilidad',locationTitle:'Título de ubicación',faqTitle:'Título de preguntas frecuentes',
 closingTitle:'Título de cierre'};
const colorLabels={ink:'Negro carbón',graphite:'Grafito oscuro',gold:'Dorado champagne',sand:'Beige cálido',white:'Blanco marfil'};
const priceTypes={general:'Tarifa general',weekday:'Día de la semana',season:'Temporada',special:'Precio especial'};
const days=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
let tab='home',state=read(),month=dateKey(),day=dateKey(),filters={date:'',name:'',state:''};
const value=f=>Object.fromEntries(new FormData(f));
const btn=(label,action,id='',css='outline',disable=false)=>'<button type="button" data-action="'+action+'" data-id="'+esc(id)+'" class="action '+css+'"'+(disable?' disabled':'')+'>'+esc(label)+'</button>';
const submit=label=>'<button type="submit" class="action gold">'+esc(label)+'</button>';
const input=(key,label,val='',attrs='')=>'<label>'+label+'<input name="'+key+'" value="'+esc(val)+'" '+attrs+'></label>';
const area=(key,label,val='',attrs='',rows=3)=>'<label>'+label+'<textarea name="'+key+'" rows="'+rows+'" '+attrs+'>'+esc(val)+'</textarea></label>';
const choose=(key,label,all,val='',attrs='')=>'<label>'+label+'<select name="'+key+'" '+attrs+'>'+all.map(([k,v])=>'<option value="'+esc(k)+'"'+(k===String(val)?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
const check=(key,label,on)=>'<label class="check"><input type="checkbox" name="'+key+'" '+(on?'checked':'')+'> '+label+'</label>';
const form=(kind,html,button='Guardar cambios')=>'<form data-form="'+kind+'">'+html+'<div class="form-actions">'+submit(button)+'</div></form>';
const grid=html=>'<div class="form-grid">'+html+'</div>';
const group=(title,html)=>'<section class="box"><h2>'+title+'</h2>'+html+'</section>';
const text=(key,label,val,attrs)=>input(key,label,val,attrs||'maxlength="160"');
const picture=(id,label='')=>asset(id,state)?'<img loading="lazy" alt="'+esc(label)+'" src="'+esc(asset(id,state,true))+'">':'';
const options=()=>[...Object.entries(photos),...Object.entries(state.uploads).map(([k,v])=>[k,'Archivo · '+v.name])];
const imageField=(key,label,val,optional=false)=>choose(key,label,[...(optional?[['','Sin imagen personalizada']]:[]),...options()],val);
const uploadField=label=>'<label>'+label+'<input name="file" type="file" accept="image/jpeg,image/png,image/webp"></label>';
function notice(message,error=false){
 const el=document.querySelector('#feedback');if(!el)return;
 el.textContent=message;el.classList.toggle('error',error);el.hidden=false;
}
function login(){
 panel.className='login-frame';
 panel.innerHTML='<section class="login-card"><a href="../" class="small-link">Volver a la web pública</a><p class="eyebrow">El Quincho · Demostración</p>'+
  '<h1>Gestión del complejo</h1><p>Acceso de demostración. Los cambios se guardan en este navegador.</p>'+
  '<form data-form="login">'+input('user','Usuario','','required autocomplete="username"')+
  input('password','Contraseña','','required type="password" autocomplete="current-password"')+
  '<p id="feedback" aria-live="polite" hidden></p>'+submit('Ingresar')+
  '<p class="demo-access">Usuario <strong>'+esc(demoAccess.user)+'</strong> <span aria-hidden="true">·</span> Contraseña <strong>'+esc(demoAccess.password)+'</strong></p></form></section>';
}
function shell(){
 panel.className='admin-layout';
 panel.innerHTML='<aside class="side"><div class="side-brand"><div>'+esc(state.site.name)+'</div><span>Gestión de la demo</span></div>'+
  '<nav aria-label="Módulos de gestión">'+Object.entries(menu).map(([k,v])=>'<button type="button" data-action="tab" data-id="'+k+'">'+v+'</button>').join('')+
  '</nav><div class="side-actions"><a href="../" target="_blank" rel="noopener">Abrir web pública</a>'+btn('Cerrar sesión','logout')+'</div></aside>'+
  '<section class="desk"><header class="desk-header"><div><p class="eyebrow">Gestión del complejo</p><h1 id="module-title"></h1></div>'+
  '<div class="local-label"><b>Modo demostración</b><span>Datos de este navegador</span></div></header>'+
  '<p id="feedback" role="status" aria-live="polite" hidden></p><div id="workspace"></div></section>';
 draw();
}
function draw(){
 const workspace=document.querySelector('#workspace');if(!workspace)return;
 theme(state.site);
 document.querySelector('#module-title').textContent=menu[tab];
 for(const b of panel.querySelectorAll('[data-action="tab"]')){if(b.dataset.id===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 workspace.innerHTML=({home:homeView,calendar:calendarView,bookings:bookingsView,content:contentView,
  gallery:()=>listView('gallery'),spaces:()=>listView('spaces'),events:()=>listView('events'),pricing:pricingView,
  faq:()=>listView('faq'),settings:settingsView})[tab]();
}
const byDate=(a,b)=>(a.date+a.time).localeCompare(b.date+b.time);
function homeView(){
 const today=dateKey(),y=today.slice(0,7),{bookings,blocked}=state;
 const confirmed=bookings.filter(x=>x.state==='confirmed');
 const pending=bookings.filter(x=>x.state==='pending');
 const upcoming=confirmed.filter(x=>x.date>=today).sort(byDate);
 const occupied=new Set([...upcoming.map(x=>x.date),...Object.keys(blocked).filter(x=>x>=today)]);
 const metrics=[['Confirmadas',confirmed.length],['Solicitudes pendientes',pending.length],['Próximos eventos',upcoming.length],
  ['Fechas ocupadas',occupied.size],['Eventos del mes',confirmed.filter(x=>x.date.startsWith(y)).length]];
 return '<div class="metrics">'+metrics.map(([a,b])=>'<article><span>'+a+'</span><strong>'+b+'</strong></article>').join('')+'</div>'+
  '<div class="two">'+group('Próximos eventos',bookingCards(upcoming.slice(0,6),'No hay próximos eventos.'))+
  group('Solicitudes pendientes',bookingCards(pending.sort(byDate).slice(0,6),'No hay solicitudes pendientes.'))+'</div>';
}
function bookingCards(rows,empty='No hay registros para estos filtros.'){
 if(!rows.length)return '<p class="subtle">'+empty+'</p>';
 return '<div class="booking-list">'+rows.map(r=>'<article><div><span class="pill '+r.state+'">'+bookingLabels[r.state]+'</span>'+
  '<h3>'+esc(r.name)+'</h3><p>'+esc(niceDate(r.date)+' · '+r.time+' · '+r.type+' · '+r.guests+' invitados')+'</p>'+
  (r.total?'<p>'+esc(money(r.total)+' · Saldo '+money(r.total-r.deposit))+'</p>':'')+'</div>'+
  btn('Ver y editar','open-booking',r.id)+'</article>').join('')+'</div>';
}
function calendarView(){
 const {start,days:calendar}=calendarMonth(month),a=availability(state,day),bookings=state.bookings.filter(r=>r.date===day).sort(byDate);
 return '<div class="two calendar-admin">'+group('Disponibilidad',
  '<div class="calendar-top"><h3>'+esc(monthName(month))+'</h3><div><button type="button" aria-label="Mes anterior" data-action="prev-month">‹</button>'+
  '<button type="button" aria-label="Mes siguiente" data-action="next-month">›</button></div></div>'+
  '<div class="calendar-grid">'+['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(k=>'<span class="weekday">'+k+'</span>').join('')+
  '<span></span>'.repeat(start)+calendar.map(date=>{const s=availability(state,date);return '<button class="day '+s+'" aria-label="'+esc(niceDate(date)+' · '+labels[s])+
  '" aria-pressed="'+(date===day)+'" type="button" data-action="day" data-id="'+date+'">'+Number(date.slice(-2))+'</button>';}).join('')+'</div>')+
  group(esc(niceDate(day)), '<p class="subtle">'+labels[a]+(state.blocked[day]?' · '+esc(state.blocked[day]):'')+'</p>'+
   '<div class="actions">'+(a==='free'?btn('Registrar reserva','new-booking',day,'gold'):'')+
   (a==='blocked'?btn('Habilitar fecha','unblock',day):a==='free'?btn('Bloquear fecha','block',day):'')+'</div>'+
   bookingCards(bookings,'No hay solicitudes ni reservas para esta fecha.'))+'</div>';
}
function bookingsView(){
 const filtered=state.bookings.filter(b=>(!filters.date||b.date===filters.date)&&(!filters.state||b.state===filters.state)&&
  (!filters.name||b.name.toLocaleLowerCase('es-AR').includes(filters.name.toLocaleLowerCase('es-AR')))).sort(byDate);
 return group('Registro de reservas',btn('Registrar reserva','new-booking',day,'gold')+
  form('filters',grid(input('date','Fecha',filters.date,'type="date"')+text('name','Nombre del cliente',filters.name)+
   choose('state','Estado',[['','Todos'],...Object.entries(bookingLabels)],filters.state)),'Aplicar filtros')+
   (Object.values(filters).some(Boolean)?btn('Limpiar filtros','clear-filters'):'')+bookingCards(filtered));
}
function bookingForm(row){
 const title=row.id?'Reserva de '+row.name:'Registrar reserva';
 dialog.innerHTML='<div class="dialog-head"><div><p class="eyebrow">Reservas</p><h2 id="record-title">'+esc(title)+'</h2></div>'+
  btn('Cerrar','close-dialog')+'</div><form data-form="booking" data-id="'+esc(row.id)+'">'+grid(
  input('name','Nombre y apellido',row.name,'required maxlength="100"')+
  input('date','Fecha',row.date,'type="date" required')+input('time','Horario',row.time||'19:00','type="time" required')+
  input('type','Tipo de evento',row.type,'required maxlength="100"')+input('guests','Invitados',row.guests||1,
  'type="number" min="1" max="'+Math.max(state.site.capacity,row.guests||1)+'" required')+
  text('phone','Teléfono',row.phone,'type="tel" maxlength="35"')+
  text('email','Correo electrónico',row.email,'type="email" maxlength="160"')+
  choose('state','Estado',Object.entries(bookingLabels),row.state||'confirmed')+
  input('total','Importe acordado',row.total||0,'type="number" min="0" max="999999999" step=".01" required')+
  input('deposit','Seña abonada',row.deposit||0,'type="number" min="0" max="999999999" step=".01" required'))+
  '<p class="balance">Saldo pendiente <strong>'+esc(money((row.total||0)-(row.deposit||0)))+'</strong></p>'+
  area('comments','Comentarios del cliente',row.comments,'maxlength="1400"')+area('notes','Observaciones internas',row.notes,'maxlength="1400"')+
  '<p class="form-feedback" aria-live="polite"></p><div class="form-actions">'+submit('Guardar reserva')+'</div></form>';
 dialog.showModal();
}
function contentView(){
 const s=state.site;
 return group('Identidad y fotografías principales',form('identity',grid(
  input('name','Nombre comercial',s.name,'required maxlength="70"')+input('tagline','Bajada de marca',s.tagline,'required maxlength="100"')+
  input('capacity','Capacidad máxima',s.capacity,'type="number" min="1" max="999" required')+
  imageField('logo','Logo',s.logo,true)+imageField('hero','Foto de portada',s.hero)+imageField('intro','Foto de presentación',s.intro)+
  imageField('location','Foto de ubicación',s.location)+imageField('closing','Foto de cierre',s.closing))+
  area('features','Características del complejo, una por línea',s.features.join('\n'),'maxlength="500"')+
  '<div class="color-grid">'+Object.entries(s.colors.detail?{...colorLabels,detail:'Acento secundario'}:colorLabels)
   .map(([k,v])=>input(k,v,s.colors[k]||palette[k],'type="color"')).join('')+'</div>'+
  '<p class="subtle">Para subir un logo o una foto personalizada, usá la biblioteca de Galería. Podés elegirlos acá después.</p>'))+
  group('Títulos, textos y botones',form('copy',grid(Object.entries(heroFields).map(([k,v])=>
   k.endsWith('Text')||k==='heroTitle'?area(k,v,s[k],'required maxlength="500"'):input(k,v,s[k],'required maxlength="120"')).join(''))));
}
function settingsView(){
 const s=state.site.contact;
 return group('Contacto y ubicación',form('settings',grid(
  input('whatsapp','WhatsApp con código de país',s.whatsapp,'type="tel" maxlength="35"')+
  input('phone','Teléfono con código de país',s.phone,'type="tel" maxlength="35"')+
  input('email','Correo electrónico',s.email,'type="email" maxlength="160"')+
  input('address','Dirección',s.address,'maxlength="180"')+
  input('maps','Enlace de Google Maps',s.maps,'type="url" maxlength="500"')+
  input('instagram','Enlace de Instagram',s.instagram,'type="url" maxlength="300"')+
  input('facebook','Enlace de Facebook',s.facebook,'type="url" maxlength="300"'))+
  area('hours','Horarios',s.hours,'maxlength="500"')+area('terms','Condiciones de reserva',s.terms,'maxlength="2000"')));
}
function pricingView(){
 return group('Visibilidad de precios',form('pricing-visibility',check('public','Mostrar tarifas en la web pública',state.site.pricing.public)))+
  listView('pricing');
}
const listing=(s,key)=>key==='pricing'?s.site.pricing.rows:s.site[key];
function listView(key){
 const rows=listing(state,key);
 const add='Agregar '+sections[key];const title=key==='pricing'?'Tarifas y señas':menu[key];
 const uploads=key==='gallery'?group('Biblioteca de fotografías',form('upload',uploadField('Subir imagen (JPG, PNG o WebP)'),'Subir imagen')+
  (Object.keys(state.uploads).length?'<div class="library">'+Object.entries(state.uploads).map(([id,v])=>
   '<article>'+picture(id,v.name)+'<span>'+esc(v.name)+'</span>'+btn('Retirar archivo','remove-file',id)+'</article>').join('')+'</div>':
   '<p class="subtle">Las seis imágenes base ya están disponibles en los selectores del panel.</p>')):'';
 return group(title,btn(add,'edit-list',key,'gold')+
  (rows.length?'<div class="edit-list">'+rows.map((row,index)=>{
   const id=key+'/'+row.id;
   return '<article>'+ (row.image?picture(row.image,row.name):'')+'<div><h3>'+esc(row.name)+'</h3>'+
    (row.text?'<p>'+esc(row.text)+'</p>':'')+
    (key==='pricing'?'<p>'+esc(priceTypes[row.kind]+' · '+money(row.value)+(row.deposit?' · Seña '+money(row.deposit):''))+'</p>':
     '<span class="pill '+(row.visible?'confirmed':'cancelled')+'">'+(row.visible?'Visible':'Oculto')+'</span>')+
    '</div><div class="actions">'+btn('Editar','edit-list',id)+
    (key==='pricing'?'':btn(row.visible?'Ocultar':'Mostrar','toggle-list',id))+
    btn('Subir','up-list',id,'outline',index===0)+btn('Bajar','down-list',id,'outline',index===rows.length-1)+
    btn('Eliminar','remove-list',id)+'</div></article>';
  }).join('')+'</div>':'<p class="subtle">Todavía no hay elementos cargados.</p>'))+uploads;
}
function editList(key,row={}){
 const hasPhoto=['gallery','spaces','events'].includes(key);
 const title=(row.id?'Editar ':'Agregar ')+sections[key];
 dialog.innerHTML='<div class="dialog-head"><div><p class="eyebrow">'+(menu[key]||'Precios')+'</p><h2 id="record-title">'+title+'</h2></div>'+
  btn('Cerrar','close-dialog')+'</div><form data-form="list" data-key="'+key+'" data-id="'+esc(row.id)+'">'+
  input('name',key==='faq'?'Pregunta':key==='gallery'?'Descripción de la foto':'Nombre',row.name,'required maxlength="160"')+
  (hasPhoto?imageField('image','Fotografía',row.image)+uploadField('Subir o reemplazar con una foto (opcional)'):'')+
  (['spaces','events','faq'].includes(key)?area('text',key==='faq'?'Respuesta':'Descripción',row.text,'required maxlength="1200"'):'')+
  (key==='spaces'?input('details','Detalles de la instalación',row.details,'maxlength="240"'):'')+
  (key==='pricing'?grid(choose('kind','Tipo de tarifa',Object.entries(priceTypes),row.kind)+
   choose('weekday','Día (para tarifas semanales)',[['','Sin día'],...days.map(x=>[x,x])],row.weekday)+
   input('from','Vigente desde (opcional)',row.from,'type="date"')+input('to','Vigente hasta (opcional)',row.to,'type="date"')+
   input('value','Importe total',row.value,'type="number" min="0" max="999999999" step=".01" required')+
   input('deposit','Seña (opcional)',row.deposit,'type="number" min="0" max="999999999" step=".01"'))+
   area('detail','Detalle',row.detail,'maxlength="400"'):check('visible','Visible en la web pública',row.visible!==false))+
  '<p class="form-feedback" aria-live="polite"></p><div class="form-actions">'+submit('Guardar')+'</div></form>';
 dialog.showModal();
}
function blockForm(date){
 dialog.innerHTML='<div class="dialog-head"><div><p class="eyebrow">Calendario</p><h2 id="record-title">Bloquear fecha</h2><p>'+esc(niceDate(date))+'</p></div>'+
  btn('Cerrar','close-dialog')+'</div><form data-form="block" data-id="'+date+'">'+input('note','Motivo (opcional)','','maxlength="180"')+
  '<p class="form-feedback" aria-live="polite"></p><div class="form-actions">'+submit('Bloquear fecha')+'</div></form>';
 dialog.showModal();
}
function checkAsset(s,id,optional=false){if((id||!optional)&&!asset(id,s))throw new Error('Elegí una imagen disponible.');}
function fileName(file){return clean(file.name).slice(0,120)||'Imagen';}
function removeUnused(s,id){
 if(!s.uploads[id])return;
 if(['logo','hero','intro','location','closing'].some(k=>s.site[k]===id)||
  ['spaces','gallery','events'].some(k=>s.site[k].some(r=>r.image===id)))return;
 delete s.uploads[id];
}
const signatures={identity:'Identidad guardada.',copy:'Textos guardados.',settings:'Configuración guardada.',
 'pricing-visibility':'Visibilidad guardada.',booking:'Reserva guardada.',block:'Fecha bloqueada.',upload:'Fotografía guardada.',list:'Elemento guardado.'};
async function submitForm(event){
 const f=event.target,kind=f.dataset.form||'';if(!kind)return;
 event.preventDefault();const data=value(f),button=event.submitter;
 if(kind==='login'){
  if(clean(data.user).toLowerCase()===demoAccess.user&&data.password===demoAccess.password){
   sessionStorage.setItem(session,'1');state=read();shell();
  }else notice('Usuario o contraseña de demostración incorrectos.',true);
  return;
 }
 if(sessionStorage.getItem(session)!=='1'){login();return;}
 if(kind==='filters'){filters={date:data.date,state:data.state,name:clean(data.name)};draw();return;}
 button.disabled=true;
 try{
  const file=f.elements.file?.files[0],image=file?await compress(file):null;
  if(kind==='upload'&&!file)throw new Error('Elegí una fotografía para subir.');
  await change(s=>{
   let fileId;
   if(image){fileId=crypto.randomUUID();s.uploads[fileId]={name:fileName(file),data:image};}
   if(kind==='booking'){const saved=saveBooking(s,data,f.dataset.id);day=saved.date;month=day;}
   if(kind==='block')setDay(s,f.dataset.id,true,data.note);
   if(kind==='identity'){
    const name=clean(data.name),tagline=clean(data.tagline),capacity=Number(data.capacity);
    if(!name||!tagline||!Number.isInteger(capacity)||capacity<1||capacity>999)throw new Error('Completá la identidad y una capacidad válida.');
    const images=['logo','hero','intro','location','closing'];
    for(const k of images)checkAsset(s,data[k],k==='logo');
    Object.assign(s.site,Object.fromEntries(images.map(k=>[k,data[k]])),{name,tagline,capacity,
     features:data.features.split(/\r?\n/).map(clean).filter(Boolean).slice(0,10),
     colors:Object.fromEntries([...Object.keys(palette),...(data.detail?['detail']:[])].map(k=>[k,data[k]]))});
   }
   if(kind==='copy')for(const k of Object.keys(heroFields)){if(!clean(data[k]))throw new Error('Completá todos los textos.');s.site[k]=clean(data[k]);}
   if(kind==='settings'){
    for(const k of ['maps','instagram','facebook'])if(clean(data[k])&&!external(clean(data[k])))throw new Error('Los enlaces deben comenzar con https://.');
    Object.assign(s.site.contact,Object.fromEntries(Object.keys(s.site.contact).map(k=>[k,clean(data[k])])));
   }
   if(kind==='pricing-visibility')s.site.pricing.public=data.public==='on';
   if(kind==='list'){
    const k=f.dataset.key,rows=listing(s,k),old=rows.find(x=>x.id===f.dataset.id),name=clean(data.name);
    if(!name)throw new Error('Completá el nombre o título.');
    const row={id:old?.id||crypto.randomUUID(),name};
    if(k!=='pricing')row.visible=data.visible==='on';
    if(['gallery','spaces','events'].includes(k)){row.image=fileId||data.image;checkAsset(s,row.image);}
    if(['spaces','events','faq'].includes(k)){row.text=clean(data.text);if(!row.text)throw new Error('Completá la descripción o respuesta.');}
    if(k==='spaces')row.details=clean(data.details);
    if(k==='pricing'){
     const {kind,weekday,from,to,detail}=data,v=Number(data.value),d=Number(data.deposit||0);
     if((kind==='weekday'&&!weekday)||(from&&to&&from>to))throw new Error('Revisá el día y el rango de vigencia.');
     if(!Number.isFinite(v)||!Number.isFinite(d)||v<0||d<0||d>v)throw new Error('La seña debe estar entre cero y el importe total.');
     Object.assign(row,{kind,weekday,from,to,detail:clean(detail),value:v,deposit:d});
    }
    if(old)rows[rows.indexOf(old)]=row;else rows.push(row);
   }
  });
  if(dialog.open)dialog.close();
  state=read();
  if(kind==='identity')shell();else draw();
  notice(signatures[kind]||'Cambios guardados.');
 }catch(error){
  const inline=f.querySelector('.form-feedback');
  if(inline)inline.textContent=error.message;else notice(error.message,true);
 }finally{button.disabled=false;}
}
async function action(event){
 const b=event.target.closest('button[data-action]');if(!b)return;
 const {action,id}=b.dataset;
 if(action==='close-dialog'){dialog.close();return;}
 if(sessionStorage.getItem(session)!=='1'){login();return;}
 if(action==='tab'){
  tab=id;draw();document.querySelector('#feedback').hidden=true;
  if(matchMedia('(max-width: 820px)').matches)document.querySelector('.desk-header').scrollIntoView({block:'start'});
  else scrollTo(0,0);
  return;
 }
 if(action==='logout'){sessionStorage.removeItem(session);tab='home';login();return;}
 if(action==='next-month'||action==='prev-month'){month=moveMonth(month,action==='next-month'?1:-1);day=month;draw();return;}
 if(action==='day'){day=id;draw();return;}
 if(action==='clear-filters'){filters={date:'',name:'',state:''};draw();return;}
 if(action==='new-booking'){bookingForm({date:id||dateKey(),type:state.site.events.find(x=>x.visible)?.name||'Otro'});return;}
 if(action==='open-booking'){const row=state.bookings.find(x=>x.id===id);if(row)bookingForm(row);return;}
 if(action==='block'){blockForm(id);return;}
 const [key,rowId]=id.split('/');
 if(action==='edit-list'){
  const data=listing(state,key).find(x=>x.id===rowId);
  if(!rowId||data)editList(key,data);return;
 }
 if((action==='remove-list'||action==='remove-file')&&!confirm('¿Retirar este elemento de la demostración?'))return;
 b.disabled=true;
 try{
  await change(s=>{
   if(action==='unblock'){setDay(s,id,false);return;}
   if(action==='remove-file'){removeUnused(s,id);if(s.uploads[id])throw new Error('La imagen está en uso. Cambiala en las secciones que la usan antes de retirarla.');return;}
   const rows=listing(s,key),index=rows.findIndex(x=>x.id===rowId);
   if(index<0)throw new Error('El elemento ya no está disponible.');
   if(action==='toggle-list')rows[index].visible=!rows[index].visible;
   if(action==='remove-list'){const [old]=rows.splice(index,1);removeUnused(s,old.image);}
   if(action==='up-list'||action==='down-list'){
    const target=index+(action==='up-list'?-1:1);
    if(target>=0&&target<rows.length)[rows[index],rows[target]]=[rows[target],rows[index]];
   }
  });
  state=read();draw();notice(action==='unblock'?'Fecha habilitada.':'Cambios guardados.');
 }catch(error){notice(error.message,true);}finally{b.disabled=false;}
}
function balance(e){
 if(!e.target.matches('form[data-form="booking"] :is([name="total"],[name="deposit"])'))return;
 const fields=e.target.form.elements;
 const total=Number(fields.total.value)||0,deposit=Number(fields.deposit.value)||0;
 e.target.form.querySelector('.balance strong').textContent=money(total-deposit);
}
document.addEventListener('submit',submitForm);
document.addEventListener('click',action);
dialog.addEventListener('input',balance);
watch(()=>{
 state=read();
 if(sessionStorage.getItem(session)==='1'){
  const brand=panel.querySelector('.side-brand>div');if(brand)brand.textContent=state.site.name;
  draw();
 }
});
theme(state.site);
if(sessionStorage.getItem(session)==='1')shell();else login();
