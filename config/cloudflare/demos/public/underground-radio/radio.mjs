import {assets,base,days,fields,initial,sections} from './radio-data.mjs';

const root = document.querySelector('#app');
const admin = root.dataset.mode === 'admin';
const storage = 'cvstudio:underground-radio:v1';
let workspace = localStorage.getItem(`${storage}:workspace`);
if (!workspace) { workspace = crypto.randomUUID(); localStorage.setItem(`${storage}:workspace`, workspace); }
let token = localStorage.getItem(`${storage}:record`) || '';
let record = {content:null,messages:[]};
let data = initial();
let tab = 'overview';
const mediaURLs = new Map();
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const color = (value, fallback) => /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
const safeURL = value => {
  if (mediaURLs.has(value)) return mediaURLs.get(value);
  if (typeof value !== 'string' || !value) return '';
  if (value.startsWith(assets) && /^[a-z0-9.-]+$/.test(value.slice(assets.length))) return value;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; } catch { return ''; }
};

function mediaDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(storage, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function mediaAccess(mode, handler) {
  const db = await mediaDB();
  try {
    const transaction = db.transaction('files',mode);
    return await new Promise((resolve,reject) => {
      const request = handler(transaction.objectStore('files'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

async function rememberMedia(file) {
  if (!/^(?:image\/(?:png|jpeg|webp|gif)|audio\/(?:mpeg|mp4|aac|wav|ogg|webm|x-wav)|video\/(?:mp4|webm))$/.test(file.type) || file.size > 6_000_000) throw Error('Usá PNG, JPG, WebP, GIF, audio compatible o video MP4/WebM de hasta 6 MB.');
  const key = `archivo:${workspace}:${crypto.randomUUID()}`;
  await mediaAccess('readwrite', store => store.put(file, key));
  mediaURLs.set(key, URL.createObjectURL(file));
  return key;
}

async function loadMedia() {
  const values = new Set(JSON.stringify(data).match(/archivo:[a-f0-9-]{36}:[a-f0-9-]{36}/g) || []);
  await Promise.allSettled([...values].map(async key => {
    if (!key.startsWith(`archivo:${workspace}:`) || mediaURLs.has(key)) return;
    const file = await mediaAccess('readonly',store => store.get(key));
    if (file) mediaURLs.set(key,URL.createObjectURL(file));
  }));
}

async function api(action, input) {
  if (input !== undefined) token = localStorage.getItem(`${storage}:record`) || '';
  const response = await fetch(`${base}api/${action}`, input === undefined ? {} : {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({workspace,token,...input})});
  const result = await response.json();
  if (!response.ok) throw Object.assign(Error(result.error || 'No se pudo completar la operación.'), {stale:result.stale});
  return result;
}

function acknowledge(result) {
  if (result.token) { token = result.token; localStorage.setItem(`${storage}:record`,token); }
  record = result;
  data = result.content || initial();
}

function status(text, failure = false) {
  const outlet = root.querySelector('[data-status]');
  if (outlet) { outlet.textContent = text; outlet.classList.toggle('error',failure); }
}

const formatTime = minutes => `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;
const minutes = value => /^\d{2}:\d{2}$/.test(value ?? '') ? Number(value.slice(0,2))*60+Number(value.slice(3)) : NaN;
function timetable() {
  const now = new Date();
  let parts;
  try { parts = new Intl.DateTimeFormat('en-US',{timeZone:data.settings.zone, weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now); }
  catch { parts = new Intl.DateTimeFormat('en-US',{timeZone:'America/Argentina/Buenos_Aires',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now); }
  const values = Object.fromEntries(parts.map(({type,value})=>[type,value]));
  const position = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(values.weekday)*1440 + Number(values.hour)*60+Number(values.minute);
  const week = 10080;
  const slots = data.programs.filter(item=>item.active).flatMap(item=>[...new Set([item.day,...String(item.repeat ?? '').split(',').map(value=>value.trim())])].filter(day=>days.includes(day)).map(day=> {
    const dayIndex = days.indexOf(day)*1440;
    const start = minutes(item.start), end = minutes(item.end);
    return {item,day,start:dayIndex+start,length:(end-start+1440)%1440};
  })).filter(slot=>slot.length > 0);
  const current = slots.find(slot=>(position-slot.start+week)%week<slot.length);
  const next = slots.map(slot=>({...slot,wait:(slot.start-position+week)%week || week})).sort((a,b)=>a.wait-b.wait).slice(0,3);
  return {current,next,slots};
}

const mediaImage = (value, alt = '') => { const url=safeURL(value); return url ? `<img src="${esc(url)}" alt="${esc(alt)}" loading="lazy">` : ''; };
const external = (url,label) => safeURL(url) ? `<a href="${esc(safeURL(url))}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : '';
const normalDate = value => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('/') : '';

function card(item, group) {
  const meta = [normalDate(item.date), item.start, item.place, item.host, item.genre, item.placement].filter(Boolean).join(' · ');
  const embed = embedURL(item.url);
  const directVideo=group==='videos' && safeURL(item.url) && (/\.(?:webm|mp4)(?:\?|$)/i.test(item.url) || mediaURLs.has(item.url));
  const cover=directVideo ? `<video controls playsinline preload="none" poster="${esc(safeURL(item.image))}" src="${esc(safeURL(item.url))}" aria-label="${esc(item.title)}"></video>` : mediaImage(item.image);
  return `<article class="tile ${item.featured?'featured':''}">${cover}<div class="tile-body">${meta ? `<p class="eyebrow">${esc(meta)}</p>` : ''}<h3>${esc(item.title)}</h3>${item.show ? `<p class="muted">${esc(item.show)}</p>` : ''}<p>${esc(item.description)}</p><div class="inline">${safeURL(item.audio)?`<button type="button" data-audio="${esc(safeURL(item.audio))}" data-track="${esc(item.title)}">▶ Reproducir</button>`:''}${embed && ['videos','podcasts'].includes(group)?`<button type="button" data-embed="${esc(embed)}">Cargar reproductor</button>`:directVideo?'':external(item.url,'Abrir enlace')}${group==='gallery'?external(item.image,'Ver imagen'):''}</div></div></article>`;
}

function embedURL(value) {
  try {
    const url = new URL(safeURL(value));
    const id = url.hostname === 'youtu.be' ? url.pathname.slice(1) : ['www.youtube.com','youtube.com','m.youtube.com'].includes(url.hostname) ? url.searchParams.get('v') : '';
    if (/^[\w-]{11}$/.test(id ?? '')) return `https://www.youtube-nocookie.com/embed/${id}`;
    if (['soundcloud.com','www.soundcloud.com'].includes(url.hostname)) return `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.href)}`;
    if (['mixcloud.com','www.mixcloud.com'].includes(url.hostname)) return `https://www.mixcloud.com/widget/iframe/?feed=${encodeURIComponent(url.pathname)}`;
  } catch { return ''; }
  return '';
}

function messageForm(contact = false) {
  return `<form class="box listener" data-listener><h3>${contact?'Escribinos':'Participá'}</h3><label>Alias<input name="name" maxlength="40" required></label><label>Tipo<select name="kind">${contact?'<option value="contacto">Contacto</option>':`${data.settings.chat?'<option value="chat">Chat de oyentes</option>':''}<option value="locutores">Mensaje a locutores</option><option value="solicitudes">Solicitud musical</option><option value="dedicatorias">Dedicatoria</option>`}</select></label><label>Mensaje<textarea name="message" maxlength="420" required placeholder="Usá solo datos de prueba"></textarea></label><label class="trap" aria-hidden="true">Sitio web<input name="website" tabindex="-1" autocomplete="off"></label><button type="submit" class="primary">Enviar mensaje de prueba</button><p data-form-status role="status"></p></form>`;
}

function chatHTML() {
  if (!data.settings.chat) return '<p>Chat desactivado en este espacio de prueba.</p>';
  const messages = record.messages.filter(message=>message.status==='approved' && message.kind==='chat');
  return messages.length ? messages.map(message=>`<p class="chat-message"><strong>${esc(message.name)}</strong><br>${esc(message.message)}</p>`).join('') : '<p>Los mensajes aprobados en el panel aparecen acá.</p>';
}

function sectionHTML(section) {
  if (section.id === 'programs') {
    const {slots}=timetable();
    return `<div class="week">${days.map(day=>`<div class="day"><h3>${day}</h3>${slots.filter(slot=>slot.day===day).sort((a,b)=>a.start-b.start).map(({item,start})=>`<article><b>${formatTime(start%1440)}–${esc(item.end)}</b><strong>${esc(item.title)}</strong><span>${esc(item.host)} · ${esc(item.genre)}</span><p>${esc(item.description)}</p></article>`).join('') || '<span class="muted">Sin programas</span>'}</div>`).join('')}</div>`;
  }
  if (section.id === 'community') return `<div class="split"><div class="box"><h3>Chat de oyentes</h3><div data-messages>${chatHTML()}</div></div>${messageForm()}</div>`;
  if (section.id === 'contact') {
    const cfg = data.settings;
    const whatsapp = String(cfg.whatsapp ?? '').replace(/\D/g,'');
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cfg.email) ? `<a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>` : '';
    return `<div class="split"><div class="box"><h3>La radio y vos</h3><p>${esc(cfg.contact)}</p><div class="inline">${email}${whatsapp ? external(`https://wa.me/${whatsapp}`,'WhatsApp') : ''}${socialLinks()}</div></div>${messageForm(true)}</div>`;
  }
  let entries=(data[section.id] || []).filter(item=>item.active);
  if (section.id==='sponsors') {
    const today=new Date().toISOString().slice(0,10);
    entries=entries.filter(item=>(!item.date||item.date<=today)&&(!item.until||item.until>=today)).sort((a,b)=>Number(b.priority||0)-Number(a.priority||0));
  } else entries.sort((a,b)=>Number(Boolean(b.featured))-Number(Boolean(a.featured)));
  return `<div class="grid">${entries.map(item=>card(item,section.id)).join('') || '<p class="muted">Todavía no hay publicaciones en esta sección.</p>'}</div>${section.id==='sponsors'?`<aside class="box ad"><h3>Anunciá en nuestra radio</h3><p>${esc(data.settings.advertise)}</p>${data.sections.some(item=>item.id==='contact'&&item.show)?'<a href="#contact">Consultar por publicidad →</a>':''}</aside>`:''}`;
}

function socialLinks() { return ['instagram','youtube','soundcloud'].map(name=>external(data.settings[name], {instagram:'Instagram',youtube:'YouTube',soundcloud:'SoundCloud'}[name])).join(''); }

function identity() {
  const cfg=data.settings;
  document.documentElement.style.setProperty('--blue',color(cfg.color,'#637dff'));
  document.documentElement.style.setProperty('--violet',color(cfg.accent,'#a078f9'));
  document.title = `${admin?'Panel · ':''}${cfg.name}`;
  document.querySelector('link[rel=icon]').href = safeURL(cfg.favicon) || `${assets}logo.svg`;
}

function publicView() {
  identity();
  const cfg = data.settings;
  const {current,next}=timetable();
  const visible=data.sections.filter(section=>section.show && sections.some(([id])=>id===section.id));
  const navigation=visible.filter(section=>section.menu).map(section=>`<a href="#${esc(section.id)}">${esc(section.label)}</a>`).join('');
  const hero = `<picture class="hero-art"><source media="(max-width: 650px)" srcset="${esc(safeURL(cfg.mobile)||`${assets}hero-mobile.webp`)}"><img src="${esc(safeURL(cfg.wide)||`${assets}hero-wide.webp`)}" alt="DJ frente a una consola en un club iluminado en azul" fetchpriority="high"></picture>`;
  root.innerHTML = `<header class="site-head"><div class="wrap header-inner"><a class="brand" href="${base}">${mediaImage(cfg.logo)}<span>${esc(cfg.name)}</span></a><nav aria-label="Menú principal">${navigation}</nav><a class="nav-player" href="#radio">Escuchar <span>↗</span></a></div></header><main><section class="hero">${hero}<div class="wrap hero-content"><p class="eyebrow">Radio independiente · Electrónica</p><h1>${esc(cfg.headline).replace(/\n/g,'<br>')}</h1><p>${esc(cfg.intro)}</p><div class="inline"><a class="primary" href="#radio">▶ Escuchá la radio</a>${visible.some(section=>section.id==='programs')?'<a class="outline" href="#programs">Ver programación</a>':''}</div></div></section><div class="wrap"><section class="player" id="radio" aria-label="Reproductor de radio"><img class="player-art" src="${esc(safeURL(current?.item.image)||`${assets}logo.svg`)}" alt=""><div class="player-text"><div class="player-label"><i></i> <span data-connection>${safeURL(cfg.stream)?'Conexión pendiente':'Audio de demostración'}</span></div><strong data-track-name>${esc(current?.item.title || (safeURL(cfg.stream)?'UR Underground Radio':'Pulso subterráneo'))}</strong><small data-track-info>${esc(current?.item.host || (safeURL(cfg.stream)?'Fuente configurada':'UR Sessions · Audio original de prueba'))}</small></div><audio preload="none"></audio><div class="wave" aria-hidden="true">${Array.from({length:19},(_,i)=>`<b style="--h:${18+(i*19%33)}px;--d:${i*47}ms"></b>`).join('')}</div><div class="controls"><button type="button" class="round" data-play aria-label="Reproducir">▶</button><button type="button" data-mute aria-label="Silenciar">◖))</button><label class="volume">Volumen<input data-volume aria-label="Volumen" type="range" min="0" max="100" value="65"></label></div></section><section class="upcoming"><h2>Próximamente en la radio</h2><div class="grid">${next.map(({item,day})=>`<article class="box"><span class="eyebrow">${esc(day)} · ${esc(item.start)}</span><h3>${esc(item.title)}</h3><p>${esc(item.host)} · ${esc(item.genre)}</p></article>`).join('')||'<p>Programación por confirmar.</p>'}</div></section>${safeURL(cfg.video)&&embedURL(cfg.video)?`<section class="box"><h2>Transmisión de video configurada</h2><button data-embed="${esc(embedURL(cfg.video))}">Cargar reproductor</button></section>`:''}${visible.map(section=>`<section class="editorial" id="${esc(section.id)}"><h2>${esc(section.label)}</h2>${sectionHTML(section)}</section>`).join('')}</div></main><footer class="footer"><div class="wrap"><strong>${esc(cfg.name)}</strong><p>${esc(cfg.footer)}</p><nav>${navigation}${socialLinks()}<a href="${base}admin/">Panel de demo</a></nav><small>Contenido ilustrativo · <a href="https://cvstudio.com.ar/">Una web desarrollada por CVStudio Argentina.</a></small></div></footer>`;
  initPlayer();
}

function initPlayer() {
  const player = root.querySelector('.player');
  const audio = player.querySelector('audio');
  const play = player.querySelector('[data-play]');
  const mute = player.querySelector('[data-mute]');
  const connection = player.querySelector('[data-connection]');
  const trackName = player.querySelector('[data-track-name]');
  const trackInfo = player.querySelector('[data-track-info]');
  const onAir = safeURL(data.settings.stream);
  const fallback = safeURL(data.settings.backup);
  const sample = `${assets}pulso-subterraneo.mp3`;
  let source = onAir || sample;
  const liveCaption = trackName.textContent;
  let live = Boolean(onAir), retries = 0, wanted = false, timer, metadataTimer;
  const resumeRadio=document.createElement('button');
  resumeRadio.type='button'; resumeRadio.textContent='Volver al dial'; resumeRadio.hidden=true;
  trackInfo.after(resumeRadio);
  resumeRadio.addEventListener('click',()=>{
    clearTimeout(timer); timer=0; audio.pause(); live=Boolean(onAir); source=onAir||sample;
    trackName.textContent=timetable().current?.item.title || (onAir?'UR Underground Radio':'Pulso subterráneo');
    trackInfo.textContent=timetable().current?.item.host || (onAir?'Fuente configurada':'UR Sessions · Audio original de prueba');
    resumeRadio.hidden=true; void start();
  });
  audio.volume = .65;
  const mark = text => { connection.textContent=text; };
  const metadata = async () => {
    const url=safeURL(data.settings.metadata);
    if (!url || !live || audio.paused) return;
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(5000),credentials:'omit'});
      if (!response.ok) return;
      const info=await response.json();
      const mount=Array.isArray(info.icestats?.source)?info.icestats.source.find(item=>item.listenurl===source):info.icestats?.source;
      const name=mount?.title || info.title || info.songtitle || info.song?.title;
      const artist=mount?.artist || info.artist || info.song?.artist;
      if (live && typeof name==='string') { trackName.textContent=name.slice(0,100); trackInfo.textContent=typeof artist==='string'?artist.slice(0,100):liveCaption; }
    } catch { /* El proveedor puede restringir CORS en su endpoint de metadatos. */ }
  };
  async function start() {
    wanted=true;
    if (audio.getAttribute('src')!==source) audio.src=source;
    mark(live?'Conectando…':'Cargando audio de prueba…');
    try { await audio.play(); } catch (error) { if (error.name!=='AbortError') { if (live) reconnect(); else mark('El navegador no pudo iniciar el audio'); } }
  }
  function reconnect() {
    if (!wanted || timer) return;
    if (++retries > 3) { wanted=false; mark('Conexión no disponible'); return; }
    if (retries===2 && fallback && fallback!==source) source=fallback;
    mark('Reconectando…');
    timer=setTimeout(()=>{timer=0; if (!wanted) return; audio.removeAttribute('src'); void start();},1500*retries);
  }
  play.addEventListener('click',()=>{
    if (wanted) { wanted=false; clearTimeout(timer); timer=0; audio.pause(); mark('Audio en pausa'); }
    else { retries=0; void start(); }
  });
  mute.addEventListener('click',()=>{ audio.muted=!audio.muted; mute.textContent=audio.muted?'×':'◖))'; mute.setAttribute('aria-label',audio.muted?'Activar sonido':'Silenciar'); });
  player.querySelector('[data-volume]').addEventListener('input',event=>{audio.volume=Number(event.target.value)/100;});
  audio.addEventListener('playing',()=>{
    retries=0; player.classList.add('playing'); play.textContent='Ⅱ'; play.setAttribute('aria-label','Pausar');
    mark(live ? (audio.duration===Infinity?'En vivo · audio conectado':'Fuente configurada · audio conectado') : 'Reproduciendo audio de demostración');
    clearInterval(metadataTimer); void metadata(); if(live) metadataTimer=setInterval(metadata,15000);
  });
  function inactive() { player.classList.remove('playing'); play.textContent='▶'; play.setAttribute('aria-label','Reproducir'); clearInterval(metadataTimer); }
  audio.addEventListener('pause',inactive);
  audio.addEventListener('ended',()=>{wanted=false; inactive(); mark('Audio de demostración finalizado');});
  audio.addEventListener('waiting',()=>{if (wanted) mark(live?'Esperando audio de la transmisión…':'Cargando audio de prueba…');});
  audio.addEventListener('error',()=>{inactive(); if(live) reconnect(); else {wanted=false; mark('Audio no disponible');}});
  root.addEventListener('click',event=>{
    const button=event.target.closest('[data-audio],[data-embed]');
    if (!button) return;
    if (button.dataset.audio) {
      clearTimeout(timer); timer=0; audio.pause(); live=false; source=button.dataset.audio; trackName.textContent=button.dataset.track; trackInfo.textContent='Biblioteca de demostración'; resumeRadio.hidden=false; void start();
      return;
    }
    const frame=document.createElement('iframe'); frame.src=button.dataset.embed; frame.title='Reproductor multimedia externo'; frame.allow='fullscreen; autoplay; encrypted-media'; frame.loading='lazy'; button.replaceWith(frame);
  });
}

const configFields = {
  live:[['stream','URL de streaming HTTPS','url'],['backup','Fuente alternativa HTTPS','url'],['metadata','Metadatos JSON Icecast o proveedor','url'],['video','URL de transmisión de video','url']],
  design:[['name','Nombre de la radio'],['logo','Logo','image'],['favicon','Favicon','image'],['wide','Portada PC','image'],['mobile','Portada celular','image'],['color','Azul principal','color'],['accent','Color secundario','color'],['headline','Título de portada','textarea'],['intro','Subtítulo','textarea'],['footer','Pie de página','textarea'],['advertise','Texto de publicidad','textarea']],
  social:[['instagram','Instagram','url'],['youtube','YouTube','url'],['soundcloud','SoundCloud','url']],
  general:[['zone','Zona horaria IANA'],['email','Correo comercial','email'],['whatsapp','WhatsApp internacional'],['contact','Texto de contacto','textarea']],
};

const nav = [['overview','Resumen'],['live','Radio en vivo'],...sections.filter(([id])=>fields[id]),['chat','Chat y moderación'],['inbox','Solicitudes y consultas'],['stats','Estadísticas'],['design','Personalización'],['social','Redes sociales'],['users','Usuarios y permisos'],['general','Configuración general']];

function input(field,item) {
  const [key,label,type='text']=field, value=item[key]??'';
  const name=`name="${key}"`;
  if (type==='flag') return `<label class="check"><input ${name} type="checkbox" ${value?'checked':''}> ${esc(label)}</label>`;
  if (type==='day') return `<label>${esc(label)}<select ${name}>${days.map(day=>`<option ${value===day?'selected':''}>${day}</option>`).join('')}</select></label>`;
  if (type==='textarea') return `<label>${esc(label)}<textarea ${name} maxlength="600">${esc(value)}</textarea></label>`;
  if (['image','audio','video'].includes(type)) return `<label>${esc(label)}<input ${name} value="${esc(value)}" placeholder="URL HTTPS o archivo de prueba" maxlength="400"><input type="file" data-upload="${key}" accept="${{image:'image/png,image/jpeg,image/webp,image/gif',audio:'audio/*',video:'video/mp4,video/webm'}[type]}"></label>`;
  return `<label>${esc(label)}<input ${name} type="${type}" value="${esc(value)}" maxlength="400" ${key==='title'?'required':''}></label>`;
}

function collection(group) {
  const list=data[group]||[];
  const item = item => `<details class="entry"><summary>${esc(item.title || 'Nueva ficha')} <span>${item.active?'Visible':'Oculta'}</span></summary><form data-entry="${group}" data-id="${esc(item.id)}"><div class="field-grid">${fields[group].map(field=>input(field,item)).join('')}${input(['active','Visible','flag'],item)}</div><div class="inline"><button class="primary">Guardar ficha</button><button type="button" data-remove="${esc(item.id)}" data-group="${group}">Eliminar</button></div></form></details>`;
  return `<div class="box"><form data-entry="${group}"><h3>Nueva ficha</h3><div class="field-grid">${fields[group].map(field=>input(field,{})).join('')}${input(['active','Visible','flag'],{active:true})}</div><button class="primary">Crear ficha</button></form></div><div class="entries">${list.map(item).join('')}</div>`;
}

function inbox(onlyChat) {
  const list=record.messages.filter(item=>onlyChat ? item.kind==='chat' : item.kind!=='chat');
  return list.map(item=>`<article class="box"><span class="eyebrow">${esc(item.kind)} · ${esc(item.status==='approved'?'Revisado':'Pendiente')}</span><h3>${esc(item.name)}</h3><p>${esc(item.message)}</p><small>${esc(new Intl.DateTimeFormat('es-AR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date(item.created)))}</small><div class="inline"><button type="button" data-moderate="approve" data-id="${item.id}">${onlyChat?'Publicar en chat':'Marcar revisada'}</button><button type="button" data-moderate="remove" data-id="${item.id}">Eliminar</button><button type="button" data-moderate="block" data-id="${item.id}">Bloquear alias</button></div></article>`).join('') || '<p class="muted">Todavía no hay mensajes en este espacio de prueba.</p>';
}

function contentPanel() {
  if (tab==='overview' || tab==='stats') return `<div class="grid">${[['Programas activos',data.programs.filter(item=>item.active).length],['Sesiones en biblioteca',data.podcasts.length],['Mensajes de prueba',record.messages.length]].map(([name,value])=>`<article class="box"><p>${name}</p><strong class="metric">${value}</strong></article>`).join('')}</div><p class="muted">Cifras de este espacio de prueba. La audiencia real queda sin datos hasta integrar las métricas del proveedor de streaming.</p>`;
  if (tab==='chat') return `<form class="box" data-settings="chat">${input(['chat','Habilitar chat','flag'],data.settings)}<label>Alias bloqueados adicionales, separados por coma<input name="blocked" value="${esc(data.blocked.join(', '))}"></label>${record.blocked?.length?`<p>Alias bloqueados por moderación: ${esc(record.blocked.join(', '))}</p>`:''}<button class="primary">Guardar moderación</button></form><div class="entries">${inbox(true)}</div>`;
  if (tab==='inbox') return `<div class="entries">${inbox(false)}</div>`;
  if (fields[tab]) return `${tab==='users'?'<p class="muted">Roles ilustrativos. Las fichas de usuarios de esta demo no otorgan acceso a CVStudio ni crean cuentas reales.</p>':''}${collection(tab)}`;
  return `<form class="box" data-settings="${tab}"><div class="field-grid">${configFields[tab].map(field=>input(field,data.settings)).join('')}</div>${tab==='live'?'<p class="muted">Probá una fuente provista por tu servidor o el audio original. El sitio recibe la emisión. La producción de audio ocurre en el servidor de la radio.</p><button type="button" data-test-source>Probar fuente</button><audio data-test-audio controls preload="none"></audio><p data-source-result role="status"></p>':''}<button class="primary">Guardar cambios</button></form>${tab==='design'?sectionEditor():''}${tab==='general'?'<div class="box"><h3>Restablecer la demostración</h3><button data-reset>Restablecer datos de prueba</button></div>':''}`;
}

function sectionEditor() {
  return `<div class="box"><h3>Orden, visibilidad y menú</h3><p class="muted">Cada cambio en esta tabla se guarda al aplicarlo.</p><div class="entries">${data.sections.map((item,index)=>`<form class="section-row" data-section="${item.id}"><label>Nombre<input name="label" value="${esc(item.label)}" required maxlength="62"></label>${input(['show','Visible','flag'],item)}${input(['menu','En menú','flag'],item)}<button>Guardar</button>${index?`<button type="button" data-move="${index}" data-dir="-1" aria-label="Subir ${esc(item.label)}">↑</button>`:''}${index<data.sections.length-1?`<button type="button" data-move="${index}" data-dir="1" aria-label="Bajar ${esc(item.label)}">↓</button>`:''}</form>`).join('')}</div></div>`;
}

function adminView(authenticated) {
  identity();
  if (!authenticated) {
    root.innerHTML=`<main class="wrap login"><a href="${base}">← Volver a la radio</a><div class="box"><img src="${assets}logo.svg" width="65" height="65" alt="UR"><p class="eyebrow">Administración · Demo</p><h1>Entrá al panel</h1><p>Usuario <strong>demo</strong> · Contraseña <strong>demo2026</strong></p><form data-login><label>Usuario<input name="user" autocomplete="username" required></label><label>Contraseña<input name="password" type="password" autocomplete="current-password" required></label><button class="primary">Ingresar</button></form><p data-status role="status"></p></div></main>`;
    return;
  }
  root.innerHTML=`<div class="admin-layout"><aside class="admin-side"><a class="brand" href="${base}"><img src="${assets}logo.svg" alt=""><span>Underground Radio</span></a><nav aria-label="Administración">${nav.map(([id,label])=>`<button type="button" data-tab="${id}" ${tab===id?'aria-current="page"':''}>${esc(label)}</button>`).join('')}</nav><label class="admin-jump">Sección del panel<select aria-label="Sección del panel" data-admin-jump>${nav.map(([id,label])=>`<option value="${id}" ${tab===id?'selected':''}>${esc(label)}</option>`).join('')}</select></label></aside><main class="admin-main"><header class="admin-head"><div><p class="eyebrow">Panel de demostración</p><h1>${esc(nav.find(([id])=>id===tab)?.[1])}</h1></div><div class="inline"><a href="${base}" target="_blank" rel="noopener">Previsualizar web ↗</a><button type="button" data-logout>Salir</button></div></header><p class="muted">Datos de prueba de este navegador. Las publicaciones y los mensajes se ven en esta misma demo.</p><p data-status role="status"></p>${contentPanel()}</main></div>`;
}

async function save(content, message='Cambios guardados.') {
  acknowledge(await api('save',{content}));
  identity();
  adminView(true);
  status(message);
}

root.addEventListener('submit', async event=>{
  const form=event.target;
  if (!form.matches('[data-login],[data-listener],[data-entry],[data-settings],[data-section]')) return;
  event.preventDefault();
  const button=form.querySelector('button[type=submit],button:not([type])');
  if (button?.disabled) return;
  if (button) button.disabled=true;
  const values=Object.fromEntries(new FormData(form));
  try {
    if (form.matches('[data-login]')) { await api('login',values); adminView(true); return; }
    if (form.matches('[data-listener]')) {
      acknowledge(await api('message',values));
      form.reset(); form.querySelector('[data-form-status]').textContent='Mensaje de prueba enviado. Queda pendiente de revisión.';
      const preview=root.querySelector('[data-messages]'); if(preview) preview.innerHTML=chatHTML();
      return;
    }
    const next=structuredClone(data);
    for(const field of form.querySelectorAll('input[type=checkbox]')) values[field.name]=field.checked;
    if (form.dataset.entry) {
      const group=form.dataset.entry;
      const item={...values,id:form.dataset.id || crypto.randomUUID()};
      next[group] = form.dataset.id ? next[group].map(entry=>entry.id===item.id?item:entry) : [item,...next[group]];
    } else if (form.dataset.section) {
      next.sections=next.sections.map(item=>item.id===form.dataset.section?{...item,...values}:item);
    } else if (form.dataset.settings==='chat') {
      next.settings.chat=values.chat;
      next.blocked=values.blocked.split(',').map(alias=>alias.trim()).filter(Boolean).slice(0,30);
    } else {
      if (values.zone) { try { new Intl.DateTimeFormat('es-AR',{timeZone:values.zone}); } catch { throw Error('Usá una zona horaria IANA válida.'); } }
      if ('name' in values && (!values.name.trim() || !values.headline.trim())) throw Error('Ingresá el nombre de la radio y el título de portada.');
      Object.assign(next.settings,values);
    }
    await save(next);
  } catch(error) {
    const outlet=form.querySelector('[data-form-status]');
    if(outlet) outlet.textContent=error.message; else status(error.message,true);
  } finally { if (button) button.disabled=false; }
});

async function openAdminTab(section) {
  tab=section;
  if (['chat','inbox','stats'].includes(tab) && localStorage.getItem(`${storage}:record`)) acknowledge(await api('read',{}));
  adminView(true);
}

root.addEventListener('change', async event=>{
  const upload=event.target;
  if ('adminJump' in upload.dataset) {
    try { await openAdminTab(upload.value); }
    catch (error) { status(error.message,true); }
    return;
  }
  if(!upload.dataset.upload || !upload.files?.[0]) return;
  try {
    const target=upload.form.elements[upload.dataset.upload];
    target.value=await rememberMedia(upload.files[0]);
    status('Archivo almacenado en este espacio. Guardá la ficha o configuración para aplicarlo.');
  } catch(error){ status(error.message,true); }
});

root.addEventListener('click', async event=>{
  if (!admin) return;
  const button=event.target.closest('button');
  if (!button || button.disabled) return;
  const {dataset}=button;
  try {
    if (dataset.tab) await openAdminTab(dataset.tab);
    if ('logout' in dataset) { await api('logout',{}); adminView(false); }
    if ('reset' in dataset && confirm('¿Restablecer los datos de prueba de este navegador?')) {
      acknowledge(await api('reset',{})); tab='overview'; adminView(true); status('Datos de prueba restablecidos.');
    }
    if (dataset.remove && confirm('¿Eliminar esta ficha de prueba?')) {
      const next=structuredClone(data); next[dataset.group]=next[dataset.group].filter(item=>item.id!==dataset.remove); await save(next,'Ficha eliminada.');
    }
    if ('move' in dataset) {
      const next=structuredClone(data), from=Number(dataset.move), to=from+Number(dataset.dir);
      [next.sections[from],next.sections[to]]=[next.sections[to],next.sections[from]]; await save(next,'Orden actualizado.');
    }
    if (dataset.moderate) {
      acknowledge(await api('moderate',{command:dataset.moderate,id:dataset.id})); adminView(true); status('Moderación guardada.');
    }
    if ('testSource' in dataset) {
      const audio=root.querySelector('[data-test-audio]'), result=root.querySelector('[data-source-result]');
      const stream=safeURL(button.form.elements.stream.value) || `${assets}pulso-subterraneo.mp3`;
      result.textContent='Probando conexión desde tu navegador…';
      audio.onplaying=()=>{result.textContent='Conexión comprobada: audio reproducible.';};
      audio.onerror=()=>{result.textContent='No se pudo reproducir esa fuente desde el navegador.';};
      audio.src=stream;
      try { await audio.play(); } catch { result.textContent='No se pudo reproducir esa fuente desde el navegador.'; }
    }
  } catch(error) { status(error.message,true); }
});

async function start() {
  if (token) {
    try { acknowledge(await api('read',{})); }
    catch(error) { if (!error.stale) throw error; token=''; localStorage.removeItem(`${storage}:record`); }
  }
  await loadMedia();
  if (admin) adminView((await api('session')).authenticated);
  else publicView();
}

window.addEventListener('storage',async event=>{
  if (!admin && event.key===`${storage}:record` && event.newValue) {
    token=event.newValue;
    const output=root.querySelector('[data-messages]');
    try { acknowledge(await api('read',{})); if(output) output.innerHTML=chatHTML(); } catch { /* La sesión conserva la última vista cargada. */ }
  }
});

start().catch(()=>{root.innerHTML=`<main class="wrap"><h1>Underground Radio</h1><p>No se pudo abrir el espacio de demostración. Volvé a cargar la página.</p><a href="${base}">Recargar</a></main>`;});
