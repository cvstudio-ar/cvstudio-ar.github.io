import {photos} from './content.js?v=2';
import {asset,availability,calendarMonth,change,dateKey,esc,external,money,monthName,moveMonth,niceDate,offset,
  phoneDigits,read,saveBooking,theme,visible,watch,whatsapp} from './store.js?v=2';

const $=s=>document.querySelector(s),main=$('main'),nav=$('#site-header'),footer=$('#site-footer'),viewer=$('#viewer'),booking=$('#booking');
const reduced=matchMedia('(prefers-reduced-motion: reduce)'), pointer=matchMedia('(hover: hover) and (pointer: fine)');
const documentRoot=document.documentElement,heroMedia=$('.hero-media');
let cover='quincho';
let state=read(),month=dateKey(),spaceIndex=0,photoIndex=0,observer,down=0;
const prev='‹',next='›';
const status={free:'Disponible',confirmed:'Reservada',blocked:'No disponible',past:'Fecha pasada'};
const rateLabels={general:'General',weekday:'Por día',season:'Temporada',special:'Especial'};
const links=[['espacio','El complejo'],['instalaciones','Instalaciones'],['galeria','Galería'],['eventos','Eventos'],['ubicacion','Ubicación']];
const socialLinks=[
 ['Instagram','https://www.instagram.com/cvstudioargentina/',
  '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".9" fill="currentColor" stroke="none"/>'],
 ['TikTok','https://www.tiktok.com/@cvstudioargentina',
  '<path fill="currentColor" stroke="none" transform="translate(.25 .5) scale(.77)" d="M17.4 3.1h3.35c.22 2.6 1.65 4.17 4.1 4.45v3.32c-1.8 0-3.35-.53-4.78-1.58v8.35c0 4.72-3.1 7.81-7.45 7.81a7.25 7.25 0 0 1-6.59-3.93A7.32 7.32 0 0 1 12.5 10.7c.51 0 1.03.05 1.5.16v3.56c-.5-.2-1-.28-1.5-.28a3.78 3.78 0 0 0-3.82 3.8 3.81 3.81 0 0 0 3.86 3.81c2.21 0 3.91-1.72 3.91-4.03V3.1z"/>'],
 ['YouTube','https://www.youtube.com/@CVStudioArgentina',
  '<rect x="2.8" y="5.1" width="18.4" height="13.8" rx="4"/><path d="m10.15 9 4.65 3-4.65 3z" fill="currentColor" stroke="none"/>'],
 ['WhatsApp','https://wa.me/5492964652318',
  '<path d="M20.7 11.93a8.76 8.76 0 0 1-13.03 7.69l-4.2 1.1 1.12-4.06A8.76 8.76 0 1 1 20.7 11.93Z"/><path fill="currentColor" stroke="none" d="M9.64 7.04h-.68c-.59 0-1.28.77-1.28 1.86 0 1.28.8 2.82 2.31 4.3 1.27 1.26 2.9 2.34 4.42 2.56.95.14 2.08-.56 2.19-1.27l.08-.55a.37.37 0 0 0-.2-.4l-1.87-.93a.42.42 0 0 0-.53.13l-.61.8a.4.4 0 0 1-.48.12 7.25 7.25 0 0 1-3.15-2.91.4.4 0 0 1 .03-.47l.49-.63a.44.44 0 0 0 .06-.44l-.76-1.93a.33.33 0 0 0-.32-.24Z"/>']
];
const attrs=(small,priority)=>priority?'fetchpriority="high"':small?'loading="lazy" decoding="async"':'decoding="async"';
function image(id,alt='',priority=false,sizes='(max-width: 700px) 100vw, 50vw'){
 const src=asset(id,state);if(!src)return '';
 const builtin=Object.hasOwn(photos,id);
 return '<img src="'+esc(src)+'"'+(builtin?' srcset="'+esc(asset(id,state,true))+' 850w, '+esc(src)+' 1671w" sizes="'+sizes+'"':'')+
  ' alt="'+esc(alt||photos[id]||'')+'" width="1671" height="941" '+attrs(!priority,priority)+'>';
}
const internal=(label,id,kind='')=>'<a class="action '+kind+'" href="#'+id+'">'+esc(label)+'</a>';
const externalLink=(label,link,kind='')=>link?'<a class="action '+kind+'" href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>':'';
const text=v=>esc(v).replace(/\n/g,'<br>');
function brand(site,entrance=false){
 return '<a class="brand"'+(entrance?' data-entrance="brand"':'')+' href="#contenido" aria-label="'+esc(site.name)+' · Inicio">'+
  (site.logo&&asset(site.logo,state)?'<img alt="" src="'+esc(asset(site.logo,state))+'">':'<span class="brand-mark" aria-hidden="true"><i></i></span>')+
  '<span><strong>'+esc(site.name)+'</strong><small>'+esc(site.tagline)+'</small></span></a>';
}
function sectionTitle(kicker,title){return '<p class="eyebrow">'+kicker+'</p><h2>'+esc(title)+'</h2>';}
function contactLinks(site){
 const c=site.contact;
 return (c.phone?'<a href="tel:+'+esc(phoneDigits(c.phone))+'">Teléfono</a>':'')+
  (c.email?'<a href="mailto:'+esc(c.email)+'">Correo</a>':'')+
  (external(c.instagram)?'<a href="'+esc(external(c.instagram))+'" target="_blank" rel="noopener noreferrer">Instagram</a>':'')+
  (external(c.facebook)?'<a href="'+esc(external(c.facebook))+'" target="_blank" rel="noopener noreferrer">Facebook</a>':'');
}
function footerSocial(){
 return '<nav class="footer-social" aria-label="Redes y contacto de CVStudio">'+socialLinks.map(([name,url,shape])=>
  '<a href="'+url+'" aria-label="'+name+'" target="_blank" rel="noopener noreferrer">'+
  '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+shape+'</svg></a>'
 ).join('')+'</nav>';
}
function render(){
 const {site}=state;
 theme(site);document.title=site.name+' — '+site.tagline;
 nav.innerHTML=brand(site,true)+'<button class="menu-toggle" data-entrance="menu" type="button" aria-controls="top-nav" aria-expanded="false">Menú</button>'+
  '<nav id="top-nav" data-entrance="menu" aria-label="Navegación principal">'+links.map(([id,label])=>'<a href="#'+id+'">'+label+'</a>').join('')+
  internal('Disponibilidad','disponibilidad','small outline')+'</nav>';
 const lines=site.heroTitle.split('\n').filter(Boolean);
 const originalTitle=lines.join(' ')==='Los mejores momentos merecen un lugar especial.';
 const headline=originalTitle?'Los mejores momentos<br class="hero-line-break"> merecen un lugar <span class="hero-accent">especial.</span>':
  lines.length>1?lines.slice(0,-1).map(esc).join('<br>')+'<br><span class="hero-accent">'+esc(lines.at(-1))+'</span>':esc(lines[0]||site.name);
 const gallery=visible(site.gallery),events=visible(site.events),specs=['Hasta '+site.capacity+' personas',...site.features];
 const rates=site.pricing.rows.filter(rate=>!rate.to||rate.to>=dateKey());
 const mapUrl=external(site.contact.maps)||(site.contact.address?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(site.contact.address):'');
 const ws=whatsapp(site,'Hola, quisiera consultar disponibilidad en '+site.name+'.');
 if(cover!==site.hero){
  heroMedia.innerHTML=image(site.hero,'',true,'100vw');
  cover=site.hero;
 }
 $('.hero-copy').innerHTML='<div class="hero-intro"><p class="eyebrow" data-entrance="eyebrow"><span></span> '+esc(site.tagline)+
  '</p><h1 id="principal" data-entrance="title">'+headline+'</h1><p class="hero-text" data-entrance="description">'+
  esc(site.heroText)+'</p><div class="actions" data-entrance="actions">'+internal(site.explore,'espacio','gold')+
  internal(site.reserve,'disponibilidad','outline')+'</div></div><a class="hero-down" data-entrance="indicator" href="#espacio"><span aria-hidden="true">↓</span> Explorá el complejo</a>';
 $('#home-sections').innerHTML=
  '<section id="espacio" class="intro section-light"><div class="wrap editorial"><div class="editorial-photo reveal">'+image(site.intro,'','', '(max-width: 800px) 100vw, 55vw')+
  '<div class="photo-note">El complejo al atardecer <span>Imagen conceptual</span></div></div><div class="intro-copy reveal">'+sectionTitle('El complejo',site.introTitle)+
  '<p>'+esc(site.introText)+'</p><ul class="features">'+specs.map((s,i)=>'<li><span aria-hidden="true">'+(i===0?'◎':'◇')+'</span>'+esc(s)+'</li>').join('')+'</ul></div></div></section>'+
  '<section id="instalaciones" class="spaces"><div class="wrap reveal"><div class="section-heading">'+sectionTitle('Instalaciones',site.spacesTitle)+'</div><div id="spaces-display"></div></div></section>'+
  '<section id="galeria" class="gallery section-light"><div class="wrap"><div class="section-heading reveal">'+sectionTitle('Galería',site.galleryTitle)+
  '</div><div class="gallery-grid">'+gallery.map((g,i)=>'<button class="gallery-frame reveal" type="button" data-photo="'+i+'" aria-label="Ampliar '+esc(g.name)+'">'+
  image(g.image,g.name)+'<span><strong>'+esc(g.name)+'</strong><b aria-hidden="true">+</b></span></button>').join('')+'</div></div></section>'+
  '<section id="eventos" class="events section-light"><div class="wrap"><div class="section-heading reveal">'+sectionTitle('Tipos de eventos',site.eventsTitle)+'</div>'+
  '<div class="events-grid">'+events.map(e=>'<article class="event reveal">'+image(e.image,'','', '(max-width: 700px) 95vw, 33vw')+
  '<div><h3>'+esc(e.name)+'</h3><p>'+esc(e.text)+'</p></div></article>').join('')+'</div></div></section>'+
  '<section id="disponibilidad" class="reservation"><div class="wrap reserve-layout"><div class="reveal">'+sectionTitle('Disponibilidad',site.bookingTitle)+
  '<p>Elegí un día en el calendario y contanos qué tenés en mente. Podés solicitar una fecha para hasta '+site.capacity+' personas.</p>'+
  '<p class="subtle">La solicitud queda pendiente hasta que se confirme desde gestión. Usá datos ficticios para probar la demo.</p>'+
  (site.pricing.public&&rates.length?'<h3>Tarifas de referencia</h3><ul class="rates">'+rates.map(p=>'<li><strong>'+esc(p.name)+'</strong> '+esc(money(p.value))+
   (p.deposit?' · Seña '+esc(money(p.deposit)):'')+'<br><small>'+esc([rateLabels[p.kind],p.kind==='weekday'?p.weekday:'',p.from?'Desde '+niceDate(p.from):'',
   p.to?'Hasta '+niceDate(p.to):'',p.detail].filter(Boolean).join(' · '))+'</small></li>').join('')+'</ul>':'')+
  '</div><div id="calendar" class="reveal"></div></div></section>'+
  '<section id="ubicacion" class="scenic location" aria-labelledby="location-contact-title"><div class="scenic-media">'+image(site.location,'','', '100vw')+
  '</div><div class="wrap location-layout"><aside class="location-info reveal"><h2 id="location-contact-title">Encontranos</h2><p>'+esc(site.contact.address||'Dirección pendiente de confirmación.')+'</p>'+
  (site.contact.hours?'<p>'+text(site.contact.hours)+'</p>':'')+
  (site.contact.address?'<details><summary>Ver en Google Maps</summary><iframe loading="lazy" title="Ubicación en Google Maps" src="https://www.google.com/maps?q='+esc(encodeURIComponent(site.contact.address))+'&amp;output=embed" referrerpolicy="no-referrer"></iframe></details>':'')+
  '<div class="actions">'+externalLink('Cómo llegar',mapUrl,'gold')+externalLink('WhatsApp',ws,'outline')+'</div>'+
  (!mapUrl&&!ws?'<small>Los datos de contacto estarán disponibles cuando se confirme la información del complejo.</small>':'')+'</aside></div></section>'+
  '<section id="preguntas" class="faq section-light"><div class="wrap faq-layout"><div class="reveal">'+sectionTitle('Preguntas frecuentes',site.faqTitle)+'</div>'+
  '<div class="faq-list reveal">'+visible(site.faq).map(q=>'<details><summary>'+esc(q.name)+'</summary><div class="answer"><p>'+text(q.text.replaceAll('{capacidad}',site.capacity))+'</p></div></details>').join('')+
  (site.contact.terms?'<details><summary>Condiciones de reserva</summary><div class="answer"><p>'+text(site.contact.terms)+'</p></div></details>':'')+'</div></div></section>'+
  '<section class="scenic closing"><div class="scenic-media">'+image(site.closing,'','', '100vw')+'</div><div class="wrap reveal"><h2>'+esc(site.closingTitle)+'</h2><div class="actions">'+
  internal(site.reserve,'disponibilidad','gold')+externalLink('Escribinos por WhatsApp',ws,'outline')+'</div></div></section>';
 footer.innerHTML='<div class="wrap foot-main">'+brand(site)+'<nav aria-label="Enlaces del pie">'+internal('Ubicación','ubicacion')+internal('Preguntas frecuentes','preguntas')+contactLinks(site)+'</nav>'+
  footerSocial()+'</div>';
 mountSpaces();drawCalendar();observe();
}
function mountSpaces(){
 const rows=visible(state.site.spaces),host=$('#spaces-display');
 if(!rows.length)return;
 spaceIndex=Math.min(spaceIndex,rows.length-1);
 host.innerHTML='<div class="spaces-layout"><div class="spaces-list" role="group" aria-label="Instalaciones">'+rows.map((s,i)=>
  '<button type="button" data-space="'+i+'" aria-controls="space-media" aria-pressed="false"><span>'+String(i+1).padStart(2,'0')+
   '</span><strong>'+esc(s.name)+'</strong><b aria-hidden="true">+</b></button>').join('')+'</div><div id="space-media" aria-live="polite"></div></div>';
 updateSpace(spaceIndex,true);
}
function updateSpace(i,initial=false){
 const rows=visible(state.site.spaces),row=rows[i];if(!row||(!initial&&i===spaceIndex))return;
 spaceIndex=i;
 document.querySelectorAll('[data-space]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.space)===i?'true':'false'));
 $('#space-media').innerHTML='<article class="space-shot">'+image(row.image,'','', '(max-width: 800px) 100vw, 60vw')+
  '<div><span class="eyebrow">'+String(i+1).padStart(2,'0')+' / '+String(rows.length).padStart(2,'0')+'</span><h3>'+esc(row.name)+'</h3>'+
  '<p>'+esc(row.text)+'</p>'+(row.details?'<small>'+esc(row.details)+'</small>':'')+'</div></article>';
}
function drawCalendar(){
 const host=$('#calendar'),{start,days}=calendarMonth(month);
 const today=dateKey(),last=offset(today,366);
 host.innerHTML='<div class="calendar-top"><h3 aria-live="polite">'+esc(monthName(month))+'</h3><div>'+
  '<button type="button" data-month="-1" aria-label="Mes anterior" '+(month.slice(0,7)<=today.slice(0,7)?'disabled':'')+'>'+prev+'</button>'+
  '<button type="button" data-month="1" aria-label="Mes siguiente" '+(month.slice(0,7)>=last.slice(0,7)?'disabled':'')+'>'+next+'</button></div></div>'+
  '<div class="calendar-grid" role="group" aria-label="Fechas disponibles">'+['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(d=>'<span class="weekday">'+d+'</span>').join('')+
  '<span></span>'.repeat(start)+days.map(d=>{const a=d>last?'blocked':availability(state,d);
  return '<button type="button" class="day '+a+'" data-request="'+d+'" aria-label="'+esc(niceDate(d)+' · '+status[a])+'" '+
   (a!=='free'?'disabled':'')+'>'+Number(d.slice(-2))+'</button>';}).join('')+'</div>'+
  '<div class="legend">'+['free','confirmed','blocked'].map(k=>'<span><i class="'+k+'"></i>'+status[k]+'</span>').join('')+'</div>';
}
function reservation(date){
 const site=state.site, types=visible(site.events).map(e=>e.name);
 booking.innerHTML='<div class="dialog-head"><div><p class="eyebrow">Disponibilidad</p><h2 id="booking-title">Solicitá tu fecha</h2><p>'+esc(niceDate(date))+'</p></div><button type="button" class="icon-btn" data-close aria-label="Cerrar formulario">×</button></div>'+
  '<form id="request-form"><input type="hidden" name="date" value="'+date+'"><div class="form-grid">'+
  '<label>Nombre y apellido<input name="name" required maxlength="100" autocomplete="off"></label>'+
  '<label>Teléfono<input name="phone" type="tel" required maxlength="35" autocomplete="off"></label>'+
  '<label>Correo electrónico<input name="email" type="email" required maxlength="160" autocomplete="off"></label>'+
  '<label>Tipo de evento<select name="type" required>'+[...new Set([...types,'Otro'])].map(t=>'<option>'+esc(t)+'</option>').join('')+'</select></label>'+
  '<label>Invitados estimados<input name="guests" type="number" min="1" max="'+site.capacity+'" required></label>'+
  '<label>Horario solicitado<input name="time" type="time" required></label></div>'+
  '<label>Comentarios (opcional)<textarea name="comments" maxlength="1400" rows="3"></textarea></label>'+
  '<p class="form-feedback" aria-live="polite"></p><p class="subtle">Usá datos ficticios. La solicitud se guarda en este navegador.</p>'+
  '<button type="submit" class="action gold">Enviar solicitud</button></form>';
 booking.showModal();
}
async function submitBooking(event){
 if(event.target.id!=='request-form')return;
 event.preventDefault();const form=event.target,button=event.submitter;button.disabled=true;
 try{
  const value=await change(s=>saveBooking(s,Object.fromEntries(new FormData(form)),'',true));
  state=read();drawCalendar();
  const ws=whatsapp(state.site,'Hola, quisiera consultar por un evento para '+value.guests+' personas el '+niceDate(value.date)+' a las '+value.time+'.');
  booking.innerHTML='<div class="dialog-head"><div><p class="eyebrow">Pendiente de confirmación</p><h2 id="booking-title">Solicitud registrada</h2></div>'+
   '<button type="button" class="icon-btn" data-close aria-label="Cerrar">×</button></div><p>Tu solicitud para el '+esc(niceDate(value.date))+
   ' quedó en el panel de gestión de este navegador.</p><div class="actions">'+externalLink('Continuar por WhatsApp',ws,'gold')+
   '<button type="button" class="action outline" data-close>Volver al calendario</button></div>';
  booking.querySelector('button').focus();
 }catch(error){form.querySelector('.form-feedback').textContent=error.message;button.disabled=false;}
}
function drawViewer(index){
 const photos=visible(state.site.gallery);if(!photos.length)return;
 photoIndex=(index+photos.length)%photos.length;
 const row=photos[photoIndex];
 if(!viewer.open){
  viewer.innerHTML='<button type="button" class="icon-btn viewer-close" data-close autofocus aria-label="Cerrar galería">×</button>'+
   '<button type="button" class="icon-btn viewer-prev" data-view="-1" aria-label="Foto anterior">'+prev+'</button>'+
   '<figure><img alt=""><figcaption aria-live="polite"></figcaption></figure>'+
   '<button type="button" class="icon-btn viewer-next" data-view="1" aria-label="Foto siguiente">'+next+'</button>';
  viewer.showModal();
 }
 const picture=viewer.querySelector('img');picture.src=asset(row.image,state);picture.alt=row.name;
 viewer.querySelector('figcaption').textContent=row.name+' · '+(photoIndex+1)+' de '+photos.length;
}
function observe(){
 observer?.disconnect();
 if(reduced.matches||!('IntersectionObserver'in window))return;
 observer=new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{
  if(isIntersecting){target.classList.remove('will-reveal');observer.unobserve(target);}
 }),{threshold:.08});
 document.querySelectorAll('.reveal').forEach(el=>{
  if(el.getBoundingClientRect().top>innerHeight*.95)el.classList.add('will-reveal');
  observer.observe(el);
 });
}
document.addEventListener('click',e=>{
 const target=e.target.closest('button');
 if(e.target.closest('#top-nav a')){nav.classList.remove('open');nav.querySelector('.menu-toggle').setAttribute('aria-expanded','false');}
 if(!target)return;
 if(target.classList.contains('menu-toggle'))target.setAttribute('aria-expanded',String(nav.classList.toggle('open')));
 if(target.dataset.space!==undefined)updateSpace(Number(target.dataset.space));
 if(target.dataset.photo!==undefined)drawViewer(Number(target.dataset.photo));
 if(target.dataset.view)drawViewer(photoIndex+Number(target.dataset.view));
 if(target.dataset.month){month=moveMonth(month,Number(target.dataset.month));drawCalendar();$('#calendar h3').setAttribute('tabindex','-1');$('#calendar h3').focus({preventScroll:true});}
 if(target.dataset.request)reservation(target.dataset.request);
 if(target.hasAttribute('data-close'))target.closest('dialog').close();
});
main.addEventListener('pointerover',e=>{
 const el=e.target.closest('[data-space]');
 if(pointer.matches&&el&&!el.contains(e.relatedTarget))updateSpace(Number(el.dataset.space));
});
booking.addEventListener('submit',submitBooking);
for(const dialog of [booking,viewer])dialog.addEventListener('click',e=>{if(e.target===dialog&&dialog===booking)dialog.close();});
viewer.addEventListener('keydown',e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();drawViewer(photoIndex+(e.key==='ArrowRight'?1:-1));}
});
viewer.addEventListener('touchstart',e=>down=e.changedTouches[0].clientX,{passive:true});
viewer.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-down;if(Math.abs(dx)>48)drawViewer(photoIndex+(dx<0?1:-1));},{passive:true});
let frame=0;
addEventListener('scroll',()=>{
 if(reduced.matches||frame)return;
 frame=requestAnimationFrame(()=>{
  frame=0;const hero=$('.hero-media');if(hero)hero.style.setProperty('--shift',Math.round(Math.min(window.scrollY,innerHeight)*.15)+'px');
 });
},{passive:true});
watch(()=>{state=read();render();});
addEventListener('pageshow',e=>{if(e.persisted){state=read();render();}});
function revealOpening(){
 if(reduced.matches||location.hash){
  delete documentRoot.dataset.opening;
  return;
 }
 const progress=$('.opening-meter progress'),percent=$('.opening-percent');
 const image=heroMedia.querySelector('img');
 const duration=2600,slowLimit=3200,completedPause=170,fade=500;
 const start=performance.now()+180;
 let imageSettled=!image||image.complete,shown=0;
 image?.decode().catch(()=>{}).finally(()=>{imageSettled=true;});
 function step(now){
  if(documentRoot.dataset.opening!=='waiting')return;
  const elapsed=Math.max(0,now-start);
  const done=elapsed>=duration&&(imageSettled||elapsed>=slowLimit);
  const value=done?100:Math.min(imageSettled?99:97,Math.floor(100*elapsed/duration));
  if(value!==shown){
   shown=value;
   progress.value=value;
   percent.textContent=value+'%';
  }
  if(!done){requestAnimationFrame(step);return;}
  setTimeout(()=>{
   if(documentRoot.dataset.opening!=='waiting')return;
   documentRoot.dataset.opening='dismissing';
   setTimeout(()=>{
    if(documentRoot.dataset.opening!=='dismissing')return;
    documentRoot.dataset.opening='reveal';
    setTimeout(()=>{delete documentRoot.dataset.opening;},1980);
   },fade);
  },completedPause);
 }
 requestAnimationFrame(step);
}
$('.skip').addEventListener('click',()=>{delete documentRoot.dataset.opening;});
reduced.addEventListener('change',e=>{if(e.matches)delete documentRoot.dataset.opening;});
render();
revealOpening();
