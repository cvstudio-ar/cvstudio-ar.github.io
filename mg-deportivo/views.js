import { escape as e, dateText, argentinaToday, visible, ordered, published, current, sortDate, computeStandings, youtube, url, sanitizeRich } from './domain.js';
import { sections as sectionLabels } from './schema.js';
const signs={search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',play:'<path d="m8 5 12 7-12 7z"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',score:'<path d="M3 20h18M5 16v-6h3v6m3 0V4h3v12m3 0V8h3v8"/>',news:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',facebook:'<path d="M14 21v-8h3l.5-4H14V7c0-1 1-2 3-2V2h-3c-3 0-5 2-5 5v2H6v4h3v8"/>',youtube:'<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',whatsapp:'<path d="M20 16a9 9 0 0 0-15-10 9 9 0 0 0-2 10l-1 5 5-1a9 9 0 0 0 13-4Z"/><path d="M8 8c-2 3 3 8 6 8l2-2-3-2-1 1-2-2 1-1-2-3z"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',left:'<path d="m14 5-7 7 7 7"/>',right:'<path d="m10 5 7 7-7 7"/>',pin:'<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2"/>'};
export const icon=k=>`<svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${signs[k] || signs.news}</svg>`;
export const imgPath=(c,v)=>/^asset:[a-z0-9-]+\.webp$/.test(v || '')?c.base+'assets/'+v.slice(6):/^media:[0-9a-f-]{36}$/.test(v || '')?(c.resolveMedia ? c.resolveMedia(v.slice(6)) : c.base+'media/'+v.slice(6)):'';
const image=(c,v,alt='')=>imgPath(c,v)?`<img src="${e(imgPath(c,v))}" alt="${e(alt)}" loading="lazy">`:'';
const get=(c,k,id)=>c.state[k].find(v=>v.id===id);
const name=(c,k,id)=>get(c,k,id)?.title || '';
const hrefFor=(c,p)=>c.href ? c.href(p) : c.base+p;
const button=(c,p,t,cls='',i='')=>`<a class="button ${cls}" href="${e(hrefFor(c,p))}">${i?icon(i):''}${e(t)}</a>`;
const link=(c,p,t,cls='')=>`<a class="${cls}" href="${e(hrefFor(c,p))}">${e(t)}</a>`;
const tag=t=>`<span class="tag">${e(t)}</span>`;
const empty=t=>`<p class="empty">${e(t)}</p>`;
const note=a=>'noticia/'+a.slug+'/';
const section=(t,html,action='')=>`<section class="section"><div class="section-head"><h2>${e(t)}</h2>${action}</div>${html}</section>`;
const token=c=>`<input type="hidden" name="challenge" value="${e(c.challenge)}">`;
const brandName=c=>{
 const [first,...rest]=(c.settings.name || 'MG Deportivo').toUpperCase().split(' ').filter(Boolean);
 return `<b>${e(first)}</b> ${e(rest.join(' '))}`;
};
const brand=c=>`<a class="brand" href="${c.base}" aria-label="${e(c.settings.name)} · Inicio">${image(c,c.design.logo)}<span>${brandName(c)}</span></a>`;
function socials(c){
 const s=c.socials;
 const wa=s.whatsapp?'https://wa.me/'+s.whatsapp.replace(/\D/g,'')+'?text='+encodeURIComponent(s.message || ''):'';
 return `<div class="socials">${[['Instagram',s.instagram],['Facebook',s.facebook],['YouTube',s.youtube],['WhatsApp',wa]].filter(([,u])=>url(u)).map(([t,u])=>`<a href="${e(url(u))}" aria-label="${t}" target="_blank" rel="noopener noreferrer">${icon(t.toLowerCase())}</a>`).join('')}</div>`;
}
function ad(c,placement){
 const v=c.state.ads.filter(a=>a.placement===placement && current(a) && current(get(c,'sponsors',a.sponsor))).sort((a,b)=>(b.priority || 0)-(a.priority || 0))[0];
 if(!v) return '';
 c.record('impression',v.id);
 const href='campana/'+v.id+'/';
 return `<aside class="ad" aria-label="Publicidad"><span>PUBLICIDAD${c.demo?' · DEMO':''}</span><a href="${e(hrefFor(c,href))}" aria-label="${e(v.title)}">${image(c,v.image,v.title) || '<strong>'+e(v.title)+'</strong><small>Anunciá con nosotros</small>'}</a></aside>`;
}
function header(c){
 const entries=visible(c.state.categories);
 const item=v=>{const p=v.route ?? 'categoria/'+v.slug+'/'; return link(c,p,v.title,c.route===p?'active':'');};
 return `<a class="skip" href="#contenido">Ir al contenido</a><header class="masthead"><div class="utility"><div class="wrap"><span>${icon('pin')} ${e(c.settings.location)}</span><div class="utility-right">${c.demo?'<span class="demo-tag">Edición demo</span>':''}${socials(c)}</div></div></div>
 <div class="wrap main-nav">${brand(c)}<nav class="desktop-nav" aria-label="Navegación principal">${entries.slice(0,8).map(item).join('')}${entries.length>8?`<details class="more"><summary>Más</summary><div>${entries.slice(8).map(item).join('')}</div></details>`:''}</nav>
 <div class="header-actions"><button class="icon-button" data-search aria-label="Buscar">${icon('search')}</button>${button(c,'transmisiones/','En vivo','live-button','play')}<button class="icon-button menu-toggle" data-menu aria-expanded="false" aria-controls="mobile-nav" aria-label="Abrir menú">${icon('menu')}</button></div></div>
 <nav id="mobile-nav" class="mobile-nav wrap" hidden aria-label="Navegación móvil">${entries.map(item).join('')}</nav>${ad(c,'Encabezado')}</header>
 <dialog id="search-dialog"><form method="get" action="${c.base}buscar/" class="search-form"><label for="q">Buscar en MG Deportivo</label><div><input id="q" name="q" type="search" required placeholder="Equipos, deportes, noticias…"><button class="button hot">Buscar</button></div></form><button class="icon-button close-dialog" aria-label="Cerrar búsqueda" data-close>×</button></dialog>`;
}
function footer(c){
 return `<footer class="footer"><div class="wrap">${ad(c,'Pie')}<div class="footer-grid"><div>${brand(c)}<p>${e(c.design.footer)}</p>${socials(c)}</div>
 <div><h3>Deportes</h3>${ordered(c.state.sports).map(s=>link(c,'disciplina/'+s.slug+'/',s.title)).join('')}</div>
 <div><h3>El portal</h3>${[['resultados/','Resultados'],['calendario/','Calendario'],['transmisiones/','Transmisiones'],['admin/','Panel administrativo']].map(([p,t])=>link(c,p,t)).join('')}</div>
 <div><h3>Contacto</h3><p>${e(c.settings.location)}</p>${c.settings.email?`<a href="mailto:${e(c.settings.email)}">${e(c.settings.email)}</a>`:''}${link(c,'contacto/','Escribinos')}${link(c,'publicidad/','Anunciá con nosotros')}${link(c,'rss.xml','Feed RSS')}</div></div>
 <div class="footer-bottom"><span>© ${argentinaToday().slice(0,4)} MG Deportivo${c.demo?' · Contenido demostrativo':''}</span><a href="https://cvstudio.com.ar/" target="_blank" rel="noopener">Una web desarrollada por CVStudio Argentina.</a></div></div></footer>`;
}
export function layout(c,{title,description,content,status=200,article,admin=false}){
 const full=title?title+' | '+c.settings.name:c.settings.name+' | Noticias, resultados y transmisiones';
 const canonical=c.origin+hrefFor(c,c.route);
 const meta=description || c.settings.description || '';
 const json=article?JSON.stringify({'@context':'https://schema.org','@type':'NewsArticle',headline:article.title,description:meta,image:imgPath(c,article.image)?[c.origin+imgPath(c,article.image)]:[],datePublished:article.date+'-03:00',author:{'@type':'Person',name:name(c,'authors',article.author) || c.settings.name},mainEntityOfPage:canonical,publisher:{'@type':'Organization',name:c.settings.name}}).replace(/</g,'\\u003c'):'';
 return {status,html:`<!doctype html><html lang="es-AR" style="--accent:${e(c.design.accent || '#DFFF00')};--bg:${e(c.design.background || '#080808')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${e(full)}</title><meta name="description" content="${e(meta)}"><meta name="robots" content="${c.indexable&&!admin&&status===200?'index,follow':'noindex,nofollow,noarchive'}"><link rel="canonical" href="${e(canonical)}">
 <meta property="og:title" content="${e(full)}"><meta property="og:description" content="${e(meta)}"><meta property="og:url" content="${e(canonical)}"><meta property="og:type" content="${article?'article':'website'}"><meta property="og:image" content="${e(c.origin+imgPath(c,article?.image || c.design.hero))}">
 <link rel="icon" href="${e(imgPath(c,c.design.favicon))}"><link rel="stylesheet" href="${c.base}style.css?v=2"><link rel="alternate" type="application/rss+xml" title="MG Deportivo" href="${c.base}rss.xml">${json?`<script type="application/ld+json">${json}</script>`:''}</head><body data-base="${c.base}"${c.browser?' data-demo-runtime="browser"':''} class="${admin?'admin-body':'public-body'}">
 ${admin?content:header(c)+'<main id="contenido">'+content+'</main>'+footer(c)}<script type="module" src="${c.base}${admin?'admin.js':'public.js'}?v=2"></script></body></html>`};
}
function card(c,a,lead=false){
 return `<article class="news-card ${lead?'lead-card':''}"><a class="card-cover" href="${hrefFor(c,note(a))}">${image(c,a.image)}<div class="card-copy"><div class="card-kicker">${tag(name(c,'categories',a.category) || 'Noticias')}<time datetime="${e(a.date)}">${dateText(a.date,{day:'numeric',month:'short'})}</time></div><h3>${e(a.title)}</h3>${lead?`<p>${e(a.subtitle || a.description)}</p>`:''}</div></a></article>`;
}
const cards=(c,rows)=>rows.length?`<div class="news-grid">${rows.map(a=>card(c,a)).join('')}</div>`:empty('Todavía no hay publicaciones para mostrar.');
function featured(c,rows){
 const items=ordered(rows.filter(a=>a.featured));
 if(!items.length) return empty('Todavía no hay noticias destacadas.');
 return `<div class="feature-grid ${items.length===1?'single':''}"><div class="carousel" data-carousel aria-label="Noticias destacadas">${items.map((a,i)=>`<div data-slide ${i?'hidden':''}>${card(c,a,true)}</div>`).join('')}
 ${items.length>1?`<div class="carousel-controls"><button class="icon-button" data-prev aria-label="Anterior">${icon('left')}</button><span data-counter aria-live="polite">1 / ${items.length}</span><button class="icon-button" data-next aria-label="Siguiente">${icon('right')}</button></div>`:''}</div>
 ${items.length>1?`<div class="feature-stack">${items.slice(1,3).map(a=>card(c,a)).join('')}</div>`:''}</div>`;
}
function hero(c){
 return `<section class="hero"><div class="hero-visual"><picture><source media="(max-width: 620px)" srcset="${e(imgPath(c,c.design.mobile || c.design.hero))}"><img src="${e(imgPath(c,c.design.hero))}" width="2172" height="724" alt="${e(c.settings.name)} · Fútbol, futsal, básquet, vóley y polideportivo" fetchpriority="high"></picture><div class="mobile-brand">${brandName(c)}</div></div>
 <div class="hero-bar"><div><span class="hero-location">${icon('pin')} ${e(c.settings.location)}</span><h1>${e(c.design.tagline)}</h1></div><div class="hero-actions">${button(c,'noticias/','Últimas noticias','hot','news')}${button(c,'resultados/','Resultados','','score')}${button(c,'transmisiones/','Transmisiones','','play')}</div></div></section>`;
}
const ticker=(c,rows)=>rows.length?`<div class="ticker"><b><span></span> ÚLTIMO MOMENTO</b><div class="ticker-list">${rows.slice(0,4).map(a=>link(c,note(a),a.title)).join('')}</div></div>`:'';
function team(c,id){
 const v=get(c,'teams',id);
 return `<span class="team">${image(c,v?.image) || `<i class="crest" aria-hidden="true">${e((v?.title || '?').split(' ').slice(0,2).map(t=>t[0]).join('').toUpperCase())}</i>`}<span>${e(v?.title || 'Equipo retirado')}</span></span>`;
}
function scores(c,rows){
 return rows.length?`<div class="score-grid">${rows.map(v=>`<article class="match"><div class="match-meta"><span>${e(name(c,'leagues',v.league))}</span><span class="${v.status==='En juego'?'on-air':''}">${e(v.status)}</span></div><div class="scoreline">${team(c,v.home)}<b>${e(v.homeScore ?? '–')} <i>:</i> ${e(v.awayScore ?? '–')}</b>${team(c,v.away)}</div>
 <small>${e(dateText(v.date))}${v.venue?' · '+e(v.venue):''}</small>${v.notes?`<p>${e(v.notes)}</p>`:''}</article>`).join('')}</div>`:empty('No hay encuentros para estos filtros.');
}
function standings(c,league){
 if(!league) return empty('Todavía no hay competencias registradas.');
 const rows=computeStandings(league,c.state);
 const units=league.model==='Sets'?'sets':league.model==='Puntos a favor'?'puntos':'goles';
 return `<div class="standings"><div class="table-title"><b>${e(league.title)}</b><span>${e([league.season,league.division,league.category].filter(Boolean).join(' · '))}</span></div><div class="table-scroll"><table><thead><tr><th>Pos.</th><th>Equipo</th><th>PJ</th><th>PG</th>${league.model==='Goles'?'<th>PE</th>':''}<th>PP</th><th title="${units} a favor">AF</th><th title="${units} en contra">EC</th><th>DIF</th><th>PTS</th></tr></thead><tbody>
 ${rows.map((r,i)=>`<tr><td>${i+1}</td><td>${team(c,r.team)}</td><td>${r.PJ}</td><td>${r.PG}</td>${league.model==='Goles'?'<td>'+r.PE+'</td>':''}<td>${r.PP}</td><td>${r.AF}</td><td>${r.EC}</td><td>${r.DIF}</td><td><b>${r.PTS}</b></td></tr>`).join('')}</tbody></table></div></div>`;
}
function player(c,v){
 const id=youtube(v.video), file=v.file==='asset:presentacion.mp4'?c.base+'assets/presentacion.mp4':imgPath(c,v.file);
 if(file) return `<video class="embedded" controls preload="none" src="${e(file)}" poster="${e(imgPath(c,v.image))}"></video>`;
 return id?`<iframe class="embedded" src="https://www.youtube-nocookie.com/embed/${id}" title="${e(v.title)}" loading="lazy" allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe><a class="text-link" href="${e(url(v.video))}" target="_blank" rel="noopener">Abrir en YouTube</a>`:'';
}
function stream(c,v,full=false){
 return `<article class="stream"><a class="stream-cover" href="${e(hrefFor(c,"transmision/"+v.id+"/"))}">${image(c,v.image)}<span class="play">${icon('play')}</span></a><div class="stream-info"><div class="stream-meta">${v.status==='En vivo'?'<span class="on-air">● EN VIVO</span>':tag(v.status)}<time>${e(dateText(v.date))}</time></div><h3>${link(c,'transmision/'+v.id+'/',v.title)}</h3><p>${e(v.description)}</p>
 ${v.status==='Programada'?`<div class="countdown" data-countdown="${e(v.date)}-03:00">${e(dateText(v.date))}</div>`:''}
 ${full?player(c,v) || (url(c.socials.youtube)?`<a class="button hot" href="${e(url(c.socials.youtube))}" target="_blank" rel="noopener">Canal oficial en YouTube</a>`:''):button(c,'transmision/'+v.id+'/','Ver transmisión','hot','play')}</div></article>`;
}
const mediaRoutes={albums:'album',interviews:'entrevista',videos:'video'};
function mediaGrid(c,rows,k){
 return rows.length?`<div class="news-grid">${rows.map(v=>`<article class="media-card"><a class="media-cover" href="${e(hrefFor(c,mediaRoutes[k]+"/"+v.id+"/"))}" aria-label="${e(v.title)}">${image(c,v.image || v.photos?.[0]?.image)}${k!=='albums'?'<span class="play">'+icon('play')+'</span>':''}</a><div><span class="muted">${e(name(c,'sports',v.discipline) || dateText(v.date,{day:'numeric',month:'short'}))}</span><h3>${link(c,mediaRoutes[k]+'/'+v.id+'/',v.title)}</h3><p>${e(v.description)}</p></div></article>`).join('')}</div>`:empty('Todavía no hay contenido en esta sección.');
}
function galleries(c,photos=[],album={}){
 return photos.length?`<div class="photo-grid" data-gallery>${photos.map(p=>`<figure><button class="photo ${album.watermark?'watermark':''}" data-photo="${e(imgPath(c,p.image))}" data-caption="${e(p.caption || '')}" data-credit="${e(p.credit || album.credit || '')}" data-mark="${Boolean(album.watermark)}" data-download="${Boolean(album.download)}" aria-label="Ampliar fotografía ${e(p.caption || '')}">${image(c,p.image,p.caption)}</button><figcaption>${e([p.caption,p.credit || album.credit].filter(Boolean).join(' · '))}</figcaption></figure>`).join('')}</div>`:'';
}
const events=(c,rows)=>rows.length?`<ul class="event-list">${rows.map(v=>`<li><div><b>${e(v.title || name(c,'teams',v.home)+' – '+name(c,'teams',v.away))}</b><span>${e([v.venue,v.status].filter(Boolean).join(' · '))}</span></div><time>${dateText(v.date)}</time></li>`).join('')}</ul>`:empty('No hay eventos para mostrar.');
const select=(key,label,options,value)=>`<label>${label}<select name="${key}">${options.map(([id,t])=>`<option value="${e(id)}" ${id===value?'selected':''}>${e(t)}</option>`).join('')}</select></label>`;
const dateField=(key,label,value)=>`<label>${label}<input type="date" name="${key}" value="${e(value || '')}"></label>`;
const input=(key,label,value='',type='text')=>`<label>${label}<input type="${type}" name="${key}" value="${e(value)}"></label>`;
const filters=body=>`<form class="filters">${body}<button class="button hot">Filtrar</button></form>`;
const choices=(c,k,all='Todas')=>[['',all],...ordered(c.state[k]).map(v=>[v.id,v.title])];
function mediaFilters(c,rows){
 const q=k=>c.query.get(k);
 return [filters(select('disciplina','Disciplina',choices(c,'sports'),q('disciplina'))+select('categoria','Categoría',choices(c,'categories'),q('categoria'))+
 input('evento','Evento',q('evento'))+dateField('fecha','Fecha',q('fecha'))),
 rows.filter(v=>(!q('disciplina')||v.discipline===q('disciplina'))&&(!q('categoria')||v.category===q('categoria'))&&(!q('evento')||v.event?.toLowerCase().includes(q('evento').toLowerCase()))&&(!q('fecha')||v.date?.startsWith(q('fecha'))))];
}
const page=(title,body,sub='')=>`<div class="wrap inner"><div class="page-head"><h1>${e(title)}</h1>${sub?`<p>${e(sub)}</p>`:''}</div>${body}</div>`;
function contact(c,commercial){
 return `<div class="contact-grid"><div><h2>${commercial?'Tu marca, cerca de la hinchada.':'Hablemos de deporte.'}</h2>
 <p>${commercial?'Contanos qué querés promocionar y dónde te gustaría que aparezca tu marca.':'Mandanos una consulta, compartí una historia o acercanos información de tu club.'}</p>
 ${commercial?`<div class="sponsor-list">${c.state.sponsors.filter(current).map(s=>`<article>${image(c,s.image,s.title)}<h3>${e(s.title)}</h3><p>${e(s.description)}</p>${url(s.link)?`<a href="${e(url(s.link))}" target="_blank" rel="noopener">Conocer sponsor</a>`:''}</article>`).join('')}</div>`:''}${socials(c)}</div>
 <form class="contact-form" method="post" action="${c.base}consulta/">${token(c)}<input type="hidden" name="kind" value="${commercial?'Publicidad':'Contacto'}"><label>Nombre<input name="title" maxlength="200" autocomplete="name" required></label><label>Correo electrónico<input name="email" type="email" maxlength="250" autocomplete="email" required></label><label>Organización<input name="company" maxlength="200" autocomplete="organization"></label><label>Mensaje<textarea name="message" maxlength="5000" rows="5" required></textarea></label><button class="button hot">Enviar consulta</button></form></div>`;
}
function home(c,notes){
 const scoreRows=sortDate(c.state.matches.filter(m=>['En juego','Finalizado'].includes(m.status)));
 const agenda=[...c.state.events,...c.state.matches].filter(v=>['Próximamente','Reprogramado'].includes(v.status) && v.date.slice(0,10)>=argentinaToday()).sort((a,b)=>a.date.localeCompare(b.date));
 const popularity=notes.filter(a=>c.reads(a.id)>0).sort((a,b)=>c.reads(b.id)-c.reads(a.id)).slice(0,4);
 const jump=(p,t)=>link(c,p,t,'text-link');
 const sports=()=>`<div class="disc-grid">${ordered(c.state.sports).map(s=>`<a href="${e(hrefFor(c,"disciplina/"+s.slug+"/"))}">${image(c,s.image)}<b>${e(s.title)}</b></a>`).join('')}</div>`;
 const blocks={
  ticker:()=>ticker(c,notes), featured:()=>section('Noticias destacadas',featured(c,notes),jump('noticias/','Todas las noticias')),
  latest:()=>section('Últimas noticias',cards(c,notes.slice(0,6)),jump('noticias/','Ver todas'))+ad(c,'Entre noticias'),
  disciplines:()=>section('Por disciplina',sports()),
  scores:()=>section('Marcadores',scores(c,scoreRows.slice(0,3)),jump('resultados/','Todos los resultados')),
  agenda:()=>section('Agenda deportiva',events(c,agenda.slice(0,4)),jump('calendario/?vista=weekend','Agenda del fin de semana')),
  standings:()=>section('Posiciones',standings(c,c.state.leagues[0]),jump('posiciones/','Ver competencias')),
  live:()=>section('Transmisiones',visible(c.state.streams).filter(v=>v.featured).slice(0,2).map(v=>stream(c,v)).join('') || empty('Próximamente habrá nuevas transmisiones.'),jump('transmisiones/','Ver programación')),
  videos:()=>section('Últimos videos',mediaGrid(c,sortDate(visible(c.state.videos)).slice(0,3),'videos'),jump('videos/','Ver videos')),
  interviews:()=>section('Entrevistas',mediaGrid(c,sortDate(visible(c.state.interviews)).slice(0,3),'interviews'),jump('entrevistas/','Ver entrevistas')),
  galleries:()=>section('Galería',mediaGrid(c,sortDate(visible(c.state.albums)).slice(0,3),'albums'),jump('galeria/','Ver álbumes')),
  ads:()=>ad(c,'Portada')+ad(c,'Sponsors'),
  popular:()=>section('Más leídas',popularity.length?`<ol class="popular">${popularity.map(a=>`<li>${link(c,note(a),a.title)}</li>`).join('')}</ol>`:empty('Las lecturas aparecerán a medida que se consulten las noticias.')),
  socials:()=>section('Seguí a MG Deportivo',socials(c))
 };
 const rows=visible(c.state.sections);
 const renderBlock=v=>{
  const html=blocks[v.id]?.() || '';
  if(v.title===sectionLabels[v.id]) return html;
  if(v.id==='ticker') return html.replace('ÚLTIMO MOMENTO</b>',e(v.title.toUpperCase())+'</b>');
  return html.replace(/<h2>[^<]*<\/h2>/,()=>'<h2>'+e(v.title)+'</h2>');
 };
 return `<div class="wrap home">${rows[0]?.id==='ticker'?renderBlock(rows[0]):''}${hero(c)}${rows.map((v,i)=>i===0&&v.id==='ticker'?'':renderBlock(v)).join('')}<div class="side-ad">${ad(c,'Lateral')}</div></div>`;
}
function article(c,a,preview){
 const share=encodeURIComponent(c.origin+hrefFor(c,note(a)));
 const related=sortDate(published(c.state.articles).filter(v=>v.id!==a.id && v.category===a.category)).slice(0,3);
 return `<div class="wrap inner"><article class="article"><div class="article-heading">${tag(name(c,'categories',a.category) || 'Noticias')}${c.demo || preview?`<span class="demo-tag">${preview?'Previsualización':'Artículo de demostración'}</span>`:''}<h1>${e(a.title)}</h1><p class="dek">${e(a.subtitle || a.description)}</p>
 <div class="byline"><strong>${e(name(c,'authors',a.author) || c.settings.name)}</strong><time datetime="${e(a.date)}">${dateText(a.date,{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})}</time></div></div>
 ${a.image?`<figure class="article-image">${image(c,a.image)}${a.credit?`<figcaption>${e(a.credit)}</figcaption>`:''}</figure>`:''}
 <div class="article-text"><div class="share-row"><span>Compartir</span><a aria-label="Compartir en WhatsApp" href="https://wa.me/?text=${encodeURIComponent(a.title+' ')+share}" target="_blank" rel="noopener">${icon('whatsapp')}</a><a aria-label="Compartir en Facebook" href="https://www.facebook.com/sharer/sharer.php?u=${share}" target="_blank" rel="noopener">${icon('facebook')}</a><button class="icon-button" data-copy>Copiar enlace</button></div>
 <div class="prose">${sanitizeRich(a.body)}</div>${player(c,a)}${galleries(c,a.photos)}${a.tags?`<div class="tags">${a.tags.split(',').map(t=>tag(t.trim())).join(' ')}</div>`:''}${ad(c,'Artículo')}</div></article>${related.length?section('Noticias relacionadas',cards(c,related)):''}</div>`;
}
function calendar(c){
 const q=k=>c.query.get(k), today=argentinaToday(), date=q('fecha');
 const base=/^\d{4}-\d{2}-\d{2}$/.test(date || '')&&Number.isFinite(Date.parse(date))?date:today;
 const shift=(d,days)=>{const x=new Date(d+'T12:00:00Z'); x.setUTCDate(x.getUTCDate()+days); return x.toISOString().slice(0,10);};
 const mode=q('vista') || 'week';
 const dow=new Date(base+'T12:00:00Z').getUTCDay();
 const from=mode==='weekend'?shift(base,dow===0?-1:(6-dow)):mode==='month'?base.slice(0,7)+'-01':base;
 const to=mode==='month'?new Date(Date.UTC(+from.slice(0,4),+from.slice(5,7),0)).toISOString().slice(0,10):shift(from,mode==='weekend'?1:mode==='day'?0:6);
 const rows=[...c.state.matches,...c.state.events].filter(v=>v.date.slice(0,10)>=from && v.date.slice(0,10)<=to &&
 (!q('disciplina') || (v.discipline || get(c,'leagues',v.league)?.discipline)===q('disciplina'))&&(!q('competencia') || v.league===q('competencia'))).sort((a,b)=>a.date.localeCompare(b.date));
 return filters(select('vista','Vista',[['day','Día'],['week','Semana'],['month','Mes'],['weekend','Fin de semana']],mode)+dateField('fecha','Desde',base)+
 select('disciplina','Disciplina',choices(c,'sports'),q('disciplina'))+select('competencia','Competencia',choices(c,'leagues'),q('competencia')))+events(c,rows);
}
export function publicPage(c){
 const parts=c.route.split('/').filter(Boolean);
 const [kind,id]=parts, q=k=>c.query.get(k);
 const notes=ordered(sortDate(published(c.state.articles)));
 const render=(title,body,sub)=>layout(c,{title,content:page(title,body,sub)});
 const missing=()=>layout(c,{title:'Página no encontrada',status:404,content:page('Página no encontrada',button(c,'','Volver al inicio','hot'))});
 if(parts.length>2) return missing();
 if(!kind) return layout(c,{content:home(c,notes)});
 if(kind==='noticia' || kind==='vista-previa'){
  const preview=kind==='vista-previa';
  const a=preview?c.user && c.state.articles.find(x=>x.id===id && (['Administrador','Editor'].includes(c.user.role)||
    (['Periodista','Colaborador'].includes(c.user.role)&&x.owner===c.user.id))):notes.find(x=>x.slug===id);
  if(!a) return missing();
  if(!preview) c.record('article',a.id);
  return layout(c,{title:a.seoTitle || a.title,description:a.seoDescription || a.description || a.subtitle,article:a,content:article(c,a,preview)});
 }
 if(kind==='disciplina' || kind==='categoria'){
  const v=(kind==='disciplina'?c.state.sports:visible(c.state.categories)).find(x=>x.slug===id);
  return v?render(v.title,cards(c,notes.filter(a=>kind==='categoria'?a.category===v.id:get(c,'categories',a.category)?.discipline===v.id))):missing();
 }
 if(kind==='transmision'){
  const v=visible(c.state.streams).find(x=>x.id===id);
  return v?render(v.title,stream(c,v,true)+ad(c,'Transmisiones')):missing();
 }
 const collection=Object.keys(mediaRoutes).find(k=>mediaRoutes[k]===kind);
 if(collection){
  const v=visible(c.state[collection]).find(x=>x.id===id);
  return v?render(v.title,`<div class="media-detail"><p>${e(v.description)}</p>${v.credit?`<p class="muted">Crédito: ${e(v.credit)}</p>`:''}${player(c,v)}${galleries(c,v.photos,v)}${url(v.link)?`<a class="button" href="${e(url(v.link))}" target="_blank" rel="noopener">Abrir enlace</a>`:''}</div>`):missing();
 }
 if(id) return missing();
 switch(kind){
  case 'noticias': return render('Últimas noticias',cards(c,notes));
  case 'buscar': {
   const term=(q('q') || '').trim().slice(0,200);
   const norm=v=>String(v || '').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
   const found=term?notes.filter(a=>[a.title,a.subtitle,a.description,a.tags,a.body,name(c,'categories',a.category)].some(v=>norm(v).includes(norm(term)))):[];
   return render('Buscar',filters(input('q','Buscar noticias',term,'search'))+(term?(found.length?cards(c,found):empty('No encontramos noticias con esos términos.')):''));
  }
  case 'resultados': {
   const rows=sortDate(c.state.matches).filter(v=>(!q('competencia') || v.league===q('competencia'))&&(!q('estado') || v.status===q('estado'))&&
   (!q('disciplina') || get(c,'leagues',v.league)?.discipline===q('disciplina')));
   return render('Resultados',filters(select('disciplina','Disciplina',choices(c,'sports'),q('disciplina'))+
   select('competencia','Competencia',choices(c,'leagues'),q('competencia'))+select('estado','Estado',[['','Todos'],...['Próximamente','En juego','Finalizado','Suspendido','Reprogramado'].map(v=>[v,v])],q('estado')))+scores(c,rows)+ad(c,'Resultados'),c.demo?'Marcadores ilustrativos de demostración.':'');
  }
  case 'posiciones': {
   const league=get(c,'leagues',q('competencia')) || c.state.leagues[0];
   return render('Tablas de posiciones',filters(select('competencia','Competencia',c.state.leagues.map(v=>[v.id,v.title]),league?.id))+standings(c,league),c.demo?'Resultados y tablas de demostración.':'');
  }
  case 'calendario': return render('Calendario deportivo',calendar(c),c.demo?'Agenda ilustrativa para probar el calendario.':'');
  case 'transmisiones': {
   const rows=visible(c.state.streams);
   return render('Transmisiones',`<div class="stream-list">${rows.filter(v=>v.status!=='Finalizada').map(v=>stream(c,v)).join('') || empty('No hay transmisiones activas o programadas.')}</div>`+
   section('Transmisiones anteriores',rows.filter(v=>v.status==='Finalizada').map(v=>stream(c,v)).join('') || empty('Todavía no hay transmisiones anteriores.'))+ad(c,'Transmisiones'),c.demo?'La agenda contiene eventos demostrativos.':'');
  }
  case 'entrevistas': case 'videos': case 'galeria': {
   const k={entrevistas:'interviews',videos:'videos',galeria:'albums'}[kind];
   const [form,rows]=mediaFilters(c,sortDate(visible(c.state[k])));
   return render({entrevistas:'Entrevistas',videos:'Videos',galeria:'Galería fotográfica'}[kind],form+mediaGrid(c,rows,k));
  }
  case 'contacto': case 'publicidad': return render(kind==='contacto'?'Contacto':'Anunciá con nosotros',contact(c,kind==='publicidad'),c.query.has('enviado')?'Recibimos tu consulta. Gracias por escribirnos.':'');
  default: return missing();
 }
}
export function adminPage(c){
 const content=c.user?`<div id="admin-root" class="admin-shell"><p class="loading">Cargando panel…</p></div>`:
 `<div class="login-layout"><div class="login-art" style="background-image:url('${e(imgPath(c,c.design.mobile))}')"></div><main class="login-panel">${brand(c)}
 <span class="eyebrow">PANEL ADMINISTRATIVO</span><h1>Ingresá al panel</h1>${c.demo?`<div class="demo-box"><strong>Acceso de demostración</strong><p>Probá las funciones del panel administrativo.</p>${c.browser?'<p>Acceso de muestra. Los cambios se guardan solo en este navegador.</p>':''}<div class="demo-values"><span>Usuario <b>demo</b></span><span>Contraseña <b>demo2026</b></span></div><button type="button" id="fill-demo" class="button">Completar credenciales</button></div>`:''}
 <form class="login-form" method="post" action="${c.base}admin/ingresar/">${token(c)}${c.query.has('error')?`<p class="error" role="alert">${c.query.get('error')==='limite'?'Demasiados intentos. Volvé a probar en unos minutos.':'Revisá el usuario y la contraseña.'}</p>`:''}
 <label>Usuario<input id="username" name="username" autocomplete="username" required></label><label>Contraseña<input id="password" type="password" name="password" autocomplete="current-password" required></label><button class="button hot">${icon('lock')} Ingresar</button></form>${link(c,'','Volver al sitio','text-link')}</main></div>`;
 return layout(c,{title:'Panel administrativo',admin:true,content});
}
