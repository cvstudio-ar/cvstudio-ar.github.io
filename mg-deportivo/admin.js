const base=document.body.dataset.base;
const root=document.querySelector('#admin-root');
const browser=document.body.dataset.demoRuntime==='browser'?await import('./browser-demo.js'):null;
const previewPath=id=>browser?browser.browserHref(base,'vista-previa/'+id+'/'):base+'vista-previa/'+id+'/';
document.querySelector('#fill-demo')?.addEventListener('click',()=>{
 document.querySelector('#username').value='demo';
 document.querySelector('#password').value='demo2026';
 document.querySelector('#username').focus();
});
const esc=value=>String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const path=value=>value==='asset:presentacion.mp4'?base+'assets/presentacion.mp4':/^asset:[a-z0-9-]+\.webp$/.test(value || '')?base+'assets/'+value.slice(6):/^media:[a-f0-9-]{36}$/.test(value || '')?(browser?model?.media?.[value.slice(6)] || '':base+'media/'+value.slice(6)):'';
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format(new Date());
const now=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires',dateStyle:'short',timeStyle:'short'}).format(new Date()).replace(' ','T');
const day=v=>v?.slice(0,10) || '';
const total=(rows,filter)=>rows.filter(filter).reduce((a,v)=>a+v.count,0);
const list=(rows,format,fallback='Todavía no hay registros.')=>rows.length?'<ul>'+rows.map(v=>'<li>'+format(v)+'</li>').join('')+'</ul>':`<p>${esc(fallback)}</p>`;
const opt=(id,title,checked)=>`<option value="${esc(id)}" ${checked?'selected':''}>${esc(title)}</option>`;
let model,flash='';
async function request(route,data){
 if(browser) return browser.demoRequest(route,data);
 const options=data===undefined?{}:{method:'POST',headers:{'x-mg-admin':'1','content-type':'application/json'},body:JSON.stringify(data)};
 const response=await fetch(base+'api/'+route+'/',options);
 let result;
 try {result=await response.json();} catch {throw new Error('El servidor no completó la solicitud.');}
 if(!response.ok) throw new Error(result.error || 'La solicitud no se pudo completar.');
 return result;
}
function notify(message,error=false){
 const box=root.querySelector('.admin-flash');
 if(box){box.className='admin-flash '+(error?'error':'success');box.textContent=message;}
}
async function refresh(){model=await request('panel');}
const href=(kind,id)=>'#'+kind+(id?'/'+encodeURIComponent(id):'');
const rows=kind=>model.records[kind] || [];
const name=(kind,id)=>rows(kind).find(v=>v.id===id)?.title || '';
function sidebar(active){
 const groups={};
 for(const [key,value] of Object.entries(model.modules))(groups[value.group] ||= []).push([key,value.label]);
 const navigation=entries=>entries.map(([k,t])=>`<a href="${href(k)}" class="${active===k?'active':''}">${esc(t)}</a>`).join('');
 return `<aside class="admin-side" id="admin-nav"><a class="brand" href="${base}admin/"><img src="${base}assets/logo.webp" alt=""><span><b>MG</b> DEPORTIVO</span></a>
 <nav aria-label="Módulos administrativos">${navigation([['resumen','Resumen general'],...(['Administrador','Gestor comercial'].includes(model.user.role)?[['estadisticas','Estadísticas']]:[])])}
 ${Object.entries(groups).map(([group,entries])=>'<h3>'+esc(group)+'</h3>'+navigation(entries)).join('')}</nav></aside>`;
}
function frame(active,html){
 root.innerHTML=sidebar(active)+`<div class="admin-main"><header class="admin-top"><div><button class="icon-button menu-toggle" data-action="menu" aria-expanded="false" aria-controls="admin-nav" aria-label="Abrir módulos">☰</button><strong>${esc(model.user.title)}</strong><span class="demo-tag">${esc(model.user.role)}</span></div><div><a class="button" href="${base}" target="_blank" rel="noopener">Ver sitio web</a><button class="button" data-action="logout">Cerrar sesión</button></div></header>
 <main class="admin-content">${html}<p class="admin-flash" role="status"></p></main></div>`;
 if(flash){notify(flash);flash='';}
}
function heading(title,subtitle='',actions=''){
 return `<div class="admin-heading"><div><h1>${esc(title)}</h1>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div><div class="admin-tools">${actions}</div></div>`;
}
function dashboard(){
 const A=rows('articles'), M=rows('matches'), T=rows('streams'), S=rows('sponsors'), Ads=rows('ads'), Q=rows('inquiries');
 const rollup=(type)=>total(model.metrics,v=>v.type===type);
 const active=v=>v.visible!==false && (!v.start || v.start<=now()) && (!v.end || v.end>now());
 const past=v=>v.date && v.date<=now();
 const soon=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
 const stats=[
  ['Noticias publicadas',A.filter(v=>['Programada','Publicada'].includes(v.status)&&past(v)).length,'articles'],
  ['Borradores y revisión',A.filter(v=>['Borrador','En revisión'].includes(v.status)).length,'articles'],
  ['Publicaciones programadas',A.filter(v=>['Programada','Publicada'].includes(v.status)&&!past(v)).length,'articles'],
  ['Visitas registradas',rollup('visit'),'estadisticas'],
  ['Resultados cargados',M.filter(v=>['En juego','Finalizado'].includes(v.status)).length,'matches'],
  ['Próximos encuentros',M.filter(v=>!past(v)&&['Próximamente','Reprogramado'].includes(v.status)).length,'events'],
  ['Transmisiones programadas',T.filter(v=>v.status==='Programada'&&!past(v)).length,'streams'],
  ['Sponsors activos',S.filter(active).length,'sponsors'],
  ['Campañas por vencer',Ads.filter(v=>active(v) && day(v.end) && day(v.end)<=soon).length,'ads'],
  ['Consultas pendientes',Q.filter(v=>v.status==='Pendiente').length,'inquiries']
 ].filter(([, ,k])=>model.modules[k] || (k==='estadisticas' && model.user.role==='Administrador'));
 const leaders=A.map(v=>({title:v.title,count:total(model.metrics,m=>m.type==='article' && m.item===v.id)})).filter(v=>v.count).sort((a,b)=>b.count-a.count).slice(0,5);
 const exportButton=browser?'<button class="button" data-action="export">Exportar datos</button>':`<a class="button" href="${base}api/exportar/">Exportar datos</a>`;
 const tools=(model.modules.articles?`<a class="button hot" href="${href('articles','nuevo')}">Nueva noticia</a>`:'')+(model.user.role==='Administrador'?exportButton:'')+
 (model.demo && model.user.id==='demo'?'<button class="button" data-action="reset">Restablecer demo</button>':'');
 return heading('Resumen general',model.demo?'Los indicadores se actualizan con la actividad de este espacio de demostración.':'Indicadores de la redacción y del portal.',tools)+
 `<div class="dash-grid">${stats.map(([t,n,k])=>`<a class="stat" href="${href(k)}"><span>${esc(t)}</span><strong>${n}</strong></a>`).join('')}</div>
 <div class="dash-panels"><section class="admin-card"><h2>Visitas</h2>${chart('visit')}</section><section class="admin-card"><h2>Noticias más leídas</h2>${list(leaders,v=>esc(v.title)+' · '+v.count)}</section><section class="admin-card"><h2>Actividad reciente</h2>${list(model.activity,v=>esc(v.message)+' · '+new Date(v.date).toLocaleDateString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'}))}</section><section class="admin-card"><h2>Para revisar</h2>${list([...Q.filter(v=>v.status==='Pendiente').map(v=>'Consulta de '+v.title),...Ads.filter(v=>active(v)&&day(v.end)&&day(v.end)<=soon).map(v=>'Campaña por vencer: '+v.title)],esc,'No hay avisos pendientes.')}</section></div>`;
}
function chart(type){
 const days={};
 for(const v of model.metrics.filter(m=>m.type===type)) days[v.day]=(days[v.day] || 0)+v.count;
 const dates=Object.entries(days).sort().slice(-14);
 if(!dates.length) return '<p>Todavía no hay datos para graficar.</p>';
 const max=Math.max(...dates.map(([,n])=>n));
 return `<div class="chart" role="img" aria-label="${esc(dates.map(([d,n])=>d+' '+n).join(', '))}">${dates.map(([d,n])=>`<span title="${d} · ${n}" style="height:${Math.max(4,n/max*90)}px"></span>`).join('')}</div><p>${dates[0][0]} — ${dates.at(-1)[0]}</p>`;
}
function statistics(){
 const sums=type=>total(model.metrics,v=>v.type===type);
 const campaigns=rows('ads').map(v=>[v.title,total(model.metrics,m=>m.type==='impression'&&m.item===v.id),total(model.metrics,m=>m.type==='click'&&m.item===v.id)]);
 return heading('Estadísticas','Registros de páginas servidas e interacciones con campañas.')+`<div class="dash-grid">${(model.user.role==='Administrador'?[['Visitas','visit'],['Lecturas','article']]:[]).concat([['Impresiones','impression'],['Clics','click']]).map(([t,k])=>`<div class="stat"><span>${t}</span><strong>${sums(k)}</strong></div>`).join('')}</div><div class="dash-panels"><section class="admin-card"><h2>Impresiones registradas</h2>${chart('impression')}</section><section class="admin-card"><h2>Por campaña</h2><div class="table-scroll"><table><thead><tr><th>Campaña</th><th>Impresiones</th><th>Clics</th></tr></thead><tbody>${campaigns.map(([t,n,c])=>`<tr><td>${esc(t)}</td><td>${n}</td><td>${c}</td></tr>`).join('')}</tbody></table></div></section></div>`;
}
function labelFor(k,v){
 if(k==='matches') return name('teams',v.home)+' · '+name('teams',v.away);
 if(k==='adjustments') return name('teams',v.team)+' · '+name('leagues',v.league);
 return v.title || v.id;
}
function statusFor(k,v){
 if(k==='ads' || k==='sponsors'){
  if(v.visible===false) return 'Inactiva';
  if(v.start && v.start>now()) return 'Programada';
  if(v.end && v.end<=now()) return 'Vencida';
  return 'Activa';
 }
 if(k==='articles' && ['Programada','Publicada'].includes(v.status)) return v.date<=now()?'Publicada':'Programada';
 return v.status || v.role || (v.visible===false?'Oculto':'');
}
function records(kind,spec){
 const create=kind==='sections'?'':`<a class="button hot" href="${href(kind,'nuevo')}">Crear registro</a>`;
 const data=[...rows(kind)].sort((a,b)=>(a.order ?? 999)-(b.order ?? 999) || String(b.date || '').localeCompare(a.date || '') || labelFor(kind,a).localeCompare(labelFor(kind,b),'es'));
 return heading(spec.label,kind==='adjustments'?'Sumá o descontá valores sobre la tabla calculada a partir de los partidos finalizados.':'',create)+
 `<div class="admin-list"><label>Buscar en ${esc(spec.label.toLowerCase())}<input type="search" data-table-search placeholder="Filtrar registros"></label><div class="table-scroll"><table><thead><tr><th>Registro</th><th>Estado</th><th>Fecha / orden</th><th>Acciones</th></tr></thead><tbody>
 ${data.map(v=>`<tr data-row><td class="admin-record-title">${esc(labelFor(kind,v))}${kind==='matches'?'<small>'+esc(name('leagues',v.league))+'</small>':''}</td><td>${esc(statusFor(kind,v))}</td><td>${esc(v.date?.replace('T',' ') || (v.order ?? ''))}</td><td class="actions"><a class="button" href="${href(kind,v.id)}">Editar</a>
 ${kind==='articles'?`<button class="button" data-action="duplicate" data-id="${esc(v.id)}">Duplicar</button><a class="button" href="${esc(previewPath(v.id))}" target="_blank" rel="noopener">Ver</a>`:''}
 ${kind==='sections'?'':`<button class="button" data-action="delete" data-id="${esc(v.id)}">Eliminar</button>`}</td></tr>`).join('')}</tbody></table></div>${data.length?'':'<p class="empty">Todavía no hay registros.</p>'}</div>`;
}
const fileAccept={image:'image/jpeg,image/png,image/webp',media:'image/jpeg,image/png,image/webp,video/mp4',mediaVideo:'video/mp4'};
function photoItem(v){
 return `<div class="photo-edit" data-photo-item data-image="${esc(v.image)}"><img src="${esc(path(v.image))}" alt=""><label>Descripción<input data-caption value="${esc(v.caption)}" maxlength="250"></label><label>Crédito<input data-credit value="${esc(v.credit)}" maxlength="250"></label>
 <div class="actions"><button type="button" class="button" data-action="photo-up" aria-label="Mover foto antes">↑</button><button type="button" class="button" data-action="photo-down" aria-label="Mover foto después">↓</button><button type="button" class="button" data-action="photo-delete">Quitar</button></div></div>`;
}
function uploadField(f,value){
 return `<div class="field-wide upload-field" data-field="${f.key}"><label>${esc(f.label)} <select data-file-ref name="${f.key}">
 ${fileOptions(f.type,value)}
 </select></label><div class="upload-control"><label>O seleccioná un archivo<input type="file" data-file data-type="${f.type}" accept="${fileAccept[f.type]}"></label><div data-file-preview>${filePreview(value,f.type)}</div></div><span class="upload-preview" data-upload-status></span></div>`;
}
function fileOptions(type,value){
 const builtin=['logo','portada','portada-movil','montaje','futbol','futsal','basquet','voley','hockey'].map(t=>['asset:'+t+'.webp',t]);
 const assets=rows('assets').filter(a=>type==='media' || type==='mediaVideo' && a.mime==='video/mp4' || type==='image' && a.mime!=='video/mp4').map(a=>[a.image,a.title]);
 const files=[...new Map([...(type==='mediaVideo'?[['asset:presentacion.mp4','Presentación MG Deportivo']]:builtin),...assets]).entries()];
 if(value && !files.some(([k])=>k===value)) files.push([value,'Archivo guardado']);
 return opt('','Sin archivo',!value)+files.map(([id,t])=>opt(id,t,id===value)).join('');
}
function filePreview(value,type){
 if(!value || !path(value)) return '';
 if(type==='mediaVideo' || rows('assets').find(v=>v.image===value)?.mime==='video/mp4') return `<video class="field-preview" src="${esc(path(value))}" preload="metadata" controls></video>`;
 return `<img class="field-preview" src="${esc(path(value))}" alt="Archivo seleccionado">`;
}
function field(f,entry){
 const currentValue=entry[f.key] ?? f.default ?? (f.type==='date' && f.key==='date'?now():'');
 const label=esc(f.label), key=f.key, value=esc(currentValue);
 const required=f.required?'required':'';
 switch(f.type){
  case 'bool': return `<label class="field-check"><input type="checkbox" name="${key}" ${currentValue?'checked':''}>${label}</label>`;
  case 'select': return `<label>${label}<select name="${key}">${opt('','Seleccionar',!value)}${f.options.map(v=>opt(v,v,v===currentValue)).join('')}</select></label>`;
  case 'ref': case 'refs': {
   const multi=f.type==='refs';
   const selected=new Set(multi?(currentValue || []):[currentValue]);
   return `<label>${label}<select name="${key}" ${multi?'multiple size="5"':''} ${required}>${multi?'':opt('','Seleccionar',!value)}${rows(f.collection).map(v=>opt(v.id,v.title,selected.has(v.id))).join('')}</select>${multi?'<small>Podés seleccionar varios equipos.</small>':''}</label>`;
  }
  case 'textarea': return `<label class="field-wide">${label}<textarea name="${key}" rows="3" maxlength="5000" ${required}>${value}</textarea></label>`;
  case 'rich': return `<div class="field-wide"><label id="rich-label" for="rich-field">${label}</label><div class="editor-toolbar">${[['bold','Negrita'],['italic','Cursiva'],['formatBlock:h2','Subtítulo'],['formatBlock:p','Párrafo'],['insertUnorderedList','Viñetas'],['insertOrderedList','Numeración']].map(([k,t])=>`<button type="button" data-format="${k}">${t}</button>`).join('')}</div><div class="rich-edit" id="rich-field" data-rich contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="rich-label">${entry.body || ''}</div></div>`;
  case 'image': case 'media': case 'mediaVideo': return uploadField(f,currentValue);
  case 'photos': return `<div class="field-wide upload-field"><label>${label}<input type="file" data-photos multiple accept="${fileAccept.image}"></label><span class="upload-preview" data-upload-status></span><div class="photo-grid" data-photos-list>${(entry.photos || []).map(photoItem).join('')}</div></div>`;
  default: {
   const type={date:'datetime-local',score:'number'}[f.type] || f.type;
   const props=f.type==='password'?'autocomplete="new-password" placeholder="Dejar vacío para conservar"':f.type==='score'?'min="0" step="1"':type==='number'?'step="1"':'';
   return `<label>${label}<input name="${key}" type="${type}" value="${f.type==='password'?'':value}" ${required} ${props}></label>`;
  }
 }
}
function editor(kind,spec,id){
 const entry=spec.singleton?(rows(kind)[0] || {}):rows(kind).find(v=>v.id===id) || {};
 const title=spec.singleton?spec.label:entry.id?'Editar · '+labelFor(kind,entry):'Nuevo registro · '+spec.label;
 const own=['Periodista','Colaborador'].includes(model.user.role);
 const fields=spec.fields.filter(f=>!(own && kind==='articles' && ['status','featured','order'].includes(f.key)));
 const actions=spec.singleton?'':`<a class="button" href="${href(kind)}">Volver a la lista</a>`;
 return heading(title,kind==='design'?'Previsualizá el diseño antes de publicarlo.':kind==='categories'?'Dejá vacía la ruta para enlazar a la página de la categoría.':'',actions)+
 `<form class="admin-editor" data-editor data-id="${esc(entry.id || '')}"><div class="admin-form-grid">${fields.map(f=>field(f,entry)).join('')}</div>
 <div class="form-actions"><button class="button hot" type="submit" value="save">${kind==='design'?'Publicar diseño':'Guardar cambios'}</button>
 ${kind==='design'?'<button class="button" type="submit" value="preview">Guardar vista previa</button>':''}
 ${kind==='articles'?'<button class="button" type="submit" value="preview">Guardar y previsualizar</button>':''}
 </div><p data-form-status role="status"></p></form>`;
}
function view(){
 const raw=location.hash.slice(1).split('/');
 const kind=raw[0] || 'resumen', id=raw[1] ? decodeURIComponent(raw[1]) : '';
 return {kind,id};
}
function render(){
 const {kind,id}=view(), spec=model.modules[kind];
 if(kind==='estadisticas' && ['Administrador','Gestor comercial'].includes(model.user.role)) return frame(kind,statistics());
 if(!spec) return frame('resumen',dashboard());
 return frame(kind,id || spec.singleton?editor(kind,spec,id):records(kind,spec));
}
function inputs(form,spec){
 const data={};
 for(const f of spec.fields){
  const el=form.elements.namedItem(f.key);
  if(f.type==='rich') data[f.key]=form.querySelector('[data-rich]').innerHTML;
  else if(f.type==='photos') data[f.key]=[...form.querySelectorAll('[data-photo-item]')].map(el=>({
   image:el.dataset.image,caption:el.querySelector('[data-caption]').value,credit:el.querySelector('[data-credit]').value}));
  else if(el) data[f.key]=f.type==='bool'?el.checked:f.type==='refs'?[...el.selectedOptions].map(o=>o.value):el.value;
 }
 return data;
}
async function saveRecord(event){
 const form=event.target;
 if(!form.matches('[data-editor]')) return;
 event.preventDefault();
 const {kind}=view(), spec=model.modules[kind], button=event.submitter;
 const preview=button?.value==='preview';
 const status=form.querySelector('[data-form-status]');
 const pending=preview?window.open('about:blank','_blank'):null;
 if(pending) pending.opener=null;
 for(const b of form.querySelectorAll('button[type=submit]')) b.disabled=true;
 try{
  const {row}=await request('registro/'+kind,{id:form.dataset.id,values:inputs(form,spec),action:preview && kind==='design'?'preview':'save'});
  if(preview){
   const route=kind==='design'?base+'?diseno=previo':previewPath(row.id);
   if(pending) pending.location=route;
   if(kind!=='design'){
    form.dataset.id=row.id;
    const slug=form.elements.namedItem('slug');
    if(slug) slug.value=row.slug;
   }
   status.className='success';
   if(pending) status.textContent=kind==='design'?'Vista previa guardada.':'Noticia guardada.';
   else {
    const jump=document.createElement('a');
    jump.href=route; jump.target='_blank'; jump.rel='noopener'; jump.textContent='Abrir vista previa';
    status.replaceChildren(jump);
   }
   await refresh();
   return;
  }
  await refresh();
  flash='Cambios guardados.';
  if(spec.singleton) render(); else location.hash=href(kind);
 } catch(error){pending?.close();status.className='error';status.textContent=error.message;}
 finally{for(const b of form.querySelectorAll('button[type=submit]')) b.disabled=false;}
}
async function prepareImage(file){
 if(file.type==='video/mp4' || /\.mp4$/i.test(file.name)) return file;
 const bitmap=await createImageBitmap(file);
 try {
  const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  const output=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.84));
  if(output?.type==='image/webp') return output;
  return file;
 } finally {bitmap.close();}
}
async function uploadFile(file){
 const bytes=await prepareImage(file);
 if(browser){
  const result=await browser.demoRequest('upload',{blob:bytes,name:file.name});
  (model.records.assets ||= []).push(result);
  (model.media ||= {})[result.id]=result.preview;
  return result;
 }
 const r=await fetch(base+'api/upload/',{method:'POST',headers:{'x-mg-admin':'1','content-type':'application/octet-stream','x-mg-filename':encodeURIComponent(file.name)},body:bytes});
 let result;
 try {result=await r.json();} catch {throw Error('No se pudo cargar el archivo.');}
 if(!r.ok) throw Error(result.error);
 (model.records.assets ||= []).push(result);
 return result;
}
async function onChange(event){
 const el=event.target;
 if(el.matches('[data-file-ref]')){
  const holder=el.closest('.upload-field');
  const type=holder.querySelector('[data-file]').dataset.type;
  holder.querySelector('[data-file-preview]').innerHTML=filePreview(el.value,type);
 }
 if(!el.matches('[data-file],[data-photos]') || !el.files.length) return;
 const holder=el.closest('.upload-field'), status=holder.querySelector('[data-upload-status]');
 const files=[...el.files], form=holder.closest('form'), buttons=[...form.querySelectorAll('button[type=submit]')];
 el.disabled=true;
 for(const b of buttons) b.disabled=true;
 status.textContent='Cargando archivos…';
 let success=0;
 try{
  for(const file of files){
   const result=await uploadFile(file);
   if(el.matches('[data-photos]')){
    holder.querySelector('[data-photos-list]').insertAdjacentHTML('beforeend',photoItem(result));
   }else{
    const select=holder.querySelector('[data-file-ref]');
    const picture=holder.querySelector('[data-file-preview]');
    select.innerHTML=fileOptions(el.dataset.type,result.image);
    picture.innerHTML=filePreview(result.image,el.dataset.type);
   }
   success++;
  }
  status.textContent=success===1?'Archivo cargado.':'Archivos cargados.';
 }catch(error){status.textContent=(success?success+' archivos cargados. ':'')+error.message;}
 finally{el.value='';el.disabled=false;for(const b of buttons) b.disabled=false;}
}
function format(button){
 const editing=root.querySelector('[data-rich]');
 const [op,mode]=button.dataset.format.split(':');
 editing.focus();
 document.execCommand(op,false,mode);
}
async function onClick(event){
 const fmt=event.target.closest('[data-format]');
 if(fmt) return format(fmt);
 const b=event.target.closest('[data-action]');
 if(!b) return;
 const {kind}=view();
 const action=b.dataset.action;
 try{
  if(action==='menu'){
   const nav=root.querySelector('.admin-side');
   nav.classList.toggle('open');
   b.setAttribute('aria-expanded',String(nav.classList.contains('open')));
  } else if(action==='export'){
   await browser.downloadBackup();
  } else if(action==='logout'){
   await request('logout',{});location.href=base+'admin/';
  } else if(action==='reset'){
   if(!confirm('¿Restablecer la demo? Se eliminarán los cambios y archivos de este espacio.')) return;
   await request('reset',{});await refresh();flash='Datos de demostración restablecidos.';render();
  } else if(action==='delete' || action==='duplicate'){
   if(action==='delete' && !confirm('¿Eliminar este registro?')) return;
   await request('registro/'+kind,{id:b.dataset.id,values:{},action});
   await refresh();flash=action==='delete'?'Registro eliminado.':'Se creó una copia en borrador.';render();
  } else if(action.startsWith('photo-')){
   const photo=b.closest('[data-photo-item]');
   if(action==='photo-up' && photo.previousElementSibling) photo.previousElementSibling.before(photo);
   if(action==='photo-down' && photo.nextElementSibling) photo.nextElementSibling.after(photo);
   if(action==='photo-delete') photo.remove();
  }
 }catch(error){notify(error.message,true);}
}
if(root){
 root.addEventListener('submit',saveRecord);
 root.addEventListener('change',onChange);
 root.addEventListener('click',onClick);
 root.addEventListener('mousedown',event=>{if(event.target.closest('[data-format]')) event.preventDefault();});
 root.addEventListener('input',event=>{
  if(!event.target.matches('[data-table-search]')) return;
  const text=event.target.value.toLowerCase();
  for(const row of root.querySelectorAll('[data-row]')) row.hidden=!row.textContent.toLowerCase().includes(text);
 });
 root.addEventListener('paste',event=>{
  if(!event.target.closest('[data-rich]')) return;
  event.preventDefault();document.execCommand('insertText',false,event.clipboardData.getData('text/plain'));
 });
 window.addEventListener('hashchange',()=>{if(model) render();});
 try{await refresh();render();}
 catch(error){root.replaceChildren();const p=document.createElement('p');p.className='error';p.textContent=error.message;root.append(p);}
}
