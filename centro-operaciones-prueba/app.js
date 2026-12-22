
const ICONS={
 home:'M3 11.5 12 4l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
 users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
 briefcase:'M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2 M3 7h18v14H3z M3 12h18',
 wallet:'M3 6h18v14H3z M16 10h5v6h-5a3 3 0 0 1 0-6z',
 megaphone:'M3 11v2h4l9 4V7l-9 4z M7 13l2 7h4l-2-6',
 calendar:'M3 5h18v16H3z M7 3v4 M17 3v4 M3 9h18',
 layers:'M12 2 2 7l10 5 10-5z M2 12l10 5 10-5 M2 17l10 5 10-5',
 folder:'M3 5h6l2 2h10v12H3z',
 plug:'M8 2v6 M16 2v6 M6 8h12v3a6 6 0 0 1-6 6v5 M9 22h6',
 link:'M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L11 4.93 M14 11a5 5 0 0 0-7.07 0L4.8 13.12a5 5 0 0 0 7.07 7.07L13 19.07',
 settings:'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7 M19.43 12.98c.04-.32.07-.65.07-.98s-.03-.66-.08-.98l2.11-1.65-2-3.46-2.49 1a7.42 7.42 0 0 0-1.69-.98L15 3.27h-4l-.35 2.66c-.61.25-1.17.58-1.69.98l-2.49-1-2 3.46 2.11 1.65c-.05.32-.08.65-.08.98s.03.66.08.98l-2.11 1.65 2 3.46 2.49-1c.52.4 1.08.73 1.69.98L11 20.73h4l.35-2.66c.61-.25 1.17-.58 1.69-.98l2.49 1 2-3.46z',
 search:'M21 21l-4.35-4.35 M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
 bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
 zap:'M13 2 3 14h8l-1 8 11-14h-8z',
 message:'M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z',
 dollar:'M12 1v22 M17 5.5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
 file:'M6 2h8l4 4v16H6z M14 2v5h5 M9 13h6 M9 17h6',
 check:'M20 6 9 17l-5-5',
 chart:'M4 19V9 M10 19V5 M16 19v-8 M22 19H2',
 clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 6v6l4 2',
 lock:'M5 11h14v11H5z M8 11V7a4 4 0 0 1 8 0v4',
 eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
 upload:'M12 16V4 M7 9l5-5 5 5 M4 20h16',
 refresh:'M20 11a8 8 0 1 0 2 5 M20 4v7h-7',
 gift:'M20 12v10H4V12 M2 7h20v5H2z M12 7v15 M12 7H7.5A2.5 2.5 0 1 1 10 4.5z M12 7h4.5A2.5 2.5 0 1 0 14 4.5z',
 shield:'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
 'shield-lock':'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z M9 11h6v5H9z M10 11V9a2 2 0 0 1 4 0v2',
 database:'M20 5c0 1.66-3.58 3-8 3S4 6.66 4 5s3.58-3 8-3 8 1.34 8 3z M4 5v7c0 1.66 3.58 3 8 3s8-1.34 8-3V5 M4 12v7c0 1.66 3.58 3 8 3s8-1.34 8-3v-7',
 copy:'M8 8h12v12H8z M4 16H3V3h13v1',
 external:'M14 3h7v7 M21 3l-9 9 M19 13v8H3V5h8',
}
function icon(name,cls=''){const d=ICONS[name]||ICONS.file;return `<svg class="ui-icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`}
const BRAND_FILES={
  facebook:'facebook-official.svg',instagram:'instagram.svg',whatsapp:'whatsapp-official.svg',
 mercadolibre:'mercadolibre-transparent.svg',mercadopago:'mercadopago.svg',resend:'resend-official.svg',
 supabase:'supabase.svg',cloudflare:'cloudflare.svg',googleanalytics:'googleanalytics.svg',canva:'canva-color.svg',
  linkedin:'linkedin.svg',openai:'openai.svg'
};
function brand(name,cls=''){const file=BRAND_FILES[name]||`${name}.svg`;return `<img class="brand-logo brand-${name} ${cls}" src="./assets/brands/${file}" alt="" aria-hidden="true">`}
const TOKEN_ICONS={'💬':'message','💵':'dollar','💰':'dollar','💲':'dollar','📄':'file','✅':'check','🛠':'briefcase','🔎':'search','⏳':'clock','👥':'users','📅':'calendar','📢':'megaphone','🎂':'gift','🔗':'link','⚠':'shield','↻':'refresh','▤':'database','👁':'eye','⬇':'upload','🔒':'lock','⚡':'zap','🏢':'briefcase','🤖':'settings','🌐':'link','🗄':'database','🎁':'gift','📊':'chart','⚙':'settings','☷':'layers','📤':'upload','🔄':'refresh','✉':'message','⌖':'link','🔑':'lock'};
function replaceIconTokens(html){for(const [t,n] of Object.entries(TOKEN_ICONS))html=html.split(t).join(icon(n));return html}


const CVSTUDIO_LEVELS={
  Aprendiz:{rank:1,commission:10,modules:['inicio','clientes','calendario','plantillas','archivos'],actions:['copy-client-sheet','upload-file']},
  Operario:{rank:2,commission:15,modules:['inicio','clientes','asistente-ia','plantillas','archivos','calendario'],actions:['send-message','new-job','job-detail','change-status','upload-file']},
  Líder:{rank:3,commission:18,modules:['inicio','clientes','asistente-ia','calendario','plantillas','archivos','colaboradores'],actions:['send-message','new-client','new-job','job-detail','change-status','deliver-work','upload-file']},
  Supervisor:{rank:4,commission:20,modules:['inicio','clientes','asistente-ia','administracion','marketing','calendario','plantillas','archivos','colaboradores','generador-url'],actions:['*']},
  Director:{rank:5,commission:20,modules:['*'],actions:['*']}
};
window.CVSTUDIO_LEVELS=CVSTUDIO_LEVELS;
const CVSTUDIO_MODULE_PERMISSIONS={
  inicio:'Inicio:ver',clientes:'Clientes:ver',plantillas:'Plantillas:ver',archivos:'Archivos:ver',
  administracion:'Administración:ver',marketing:'Marketing:ver',calendario:'Calendario:ver',
  colaboradores:'Colaboradores:ver',integraciones:'Integraciones:ver',configuracion:'Configuración:ver',
  'generador-url':'Espacios de clientes:ver'
};
const CVSTUDIO_ACTION_PERMISSIONS={
  'copy-client-sheet':'Clientes:ver','upload-file':'Archivos:subir'
};
window.CVStudioAccess={
  level:'Aprendiz',collaborator:null,ready:false,owner:false,
  canModule(id){
    if(!this.ready)return false;
    if(['seguridad-marca','monitoreo-clientes','desarrollos'].includes(id))return this.owner&&window.CVStudioBrandSecurity?.hasAccess()===true;
    if(this.owner&&this.level==='Director')return true;
    const permitted=(CVSTUDIO_LEVELS[this.level]||CVSTUDIO_LEVELS.Aprendiz).modules;
    const required=id==='clientes'&&this.level==='Aprendiz'?'Producción CV:registrar':CVSTUDIO_MODULE_PERMISSIONS[id];
    return Boolean(required&&permitted.includes(id)&&Array.isArray(this.collaborator?.permissions)&&this.collaborator.permissions.includes(required));
  },
  canAction(action){
    if(!this.ready)return false;
    if(this.owner&&this.level==='Director')return true;
    const permitted=(CVSTUDIO_LEVELS[this.level]||CVSTUDIO_LEVELS.Aprendiz).actions;
    const required=CVSTUDIO_ACTION_PERMISSIONS[action];
    return Boolean(required&&permitted.includes(action)&&Array.isArray(this.collaborator?.permissions)&&this.collaborator.permissions.includes(required));
  },
  set(level,collab,isOwner=false){
    this.owner=Boolean(isOwner);
    this.level=this.owner&&level==='Director'?'Director':(CVSTUDIO_LEVELS[level]&&level!=='Director'?level:'Aprendiz');
    this.collaborator=collab||null;
    this.ready=true;
    document.dispatchEvent(new CustomEvent('cvstudio:access-ready',{detail:{level:this.level}}));
  }
};

const modules = [
  ['inicio','home','Inicio','Resumen general de la actividad de CVStudio.'],
  ['clientes','file','Producción CV','Contador, importes registrados y comisiones de trabajos realizados.'],
  ['asistente-ia','message','Asistente CV','Prepará consultas y redacciones desde el Centro de Operaciones, sin cargos adicionales.'],
  ['evaluaciones','check','Entrevistas y simulacros','Creá enlaces cronometrados, seguí intentos y analizá resultados.'],
  ['administracion','wallet','Administración','Controlá ingresos, fondos, precios, colaboradores y liquidaciones.'],
  ['marketing','megaphone','Marketing','Gestioná campañas, presupuesto y resultados en todos los canales.'],
  ['calendario','calendar','Calendario','Organizá campañas, entregas, cumpleaños y tareas del equipo.'],
  ['plantillas','layers','Plantillas','Gestioná las plantillas oficiales para cada servicio.'],
  ['archivos','folder','Archivos','Organizá documentos, imágenes y entregables de CVStudio.'],
  ['integraciones','plug','Integraciones','Conectá y controlá las herramientas externas de CVStudio.'],
  ['colaboradores','users','Colaboradores','Administrá usuarios, roles, comisiones y beneficios del equipo.'],
  ['generador-url','link','Espacios de clientes',''],
  ['monitoreo-clientes','users','Clientes','Administración técnica de proyectos y monitoreo web.'],
  ['desarrollos','layers','Desarrollos y despliegues','Inventario privado, publicaciones y entrega de proyectos.'],
  ['seguridad-marca','shield-lock','Seguridad y Protección de Marca','Expediente, privacidad y documentación institucional.'],
  ['configuracion','settings','Configuración','Gestioná el sistema, licencias, respaldos y reglas internas.']
];

const clients = [
  {id:1,name:'María Gómez',initials:'MG',service:'CV Profesional',status:'En proceso',color:'#9b5de5',time:'09:35',phone:'+54 9 11 2345-6789',email:'mariagomez@email.com'},
  {id:2,name:'Juan Pérez',initials:'JP',service:'LinkedIn',status:'Esperando pago',color:'#ff8a1f',time:'08:50',phone:'+54 9 11 4567-2222',email:'juan@email.com'},
  {id:3,name:'Laura Fernández',initials:'LF',service:'Combo CV + LinkedIn',status:'Entregado',color:'#35d07f',time:'Ayer',phone:'+54 9 11 7788-1200',email:'laura@email.com'},
  {id:4,name:'Agustina Roa',initials:'AR',service:'CV Profesional',status:'En proceso',color:'#3b82f6',time:'Ayer',phone:'+54 9 351 112-9000',email:'agustina@email.com'},
  {id:5,name:'Carlos Benítez',initials:'CB',service:'CV Profesional',status:'Esperando pago',color:'#ffd23f',time:'2 días',phone:'+54 9 341 333-2233',email:'carlos@email.com'},
  {id:6,name:'Sofía Díaz',initials:'SD',service:'LinkedIn',status:'Entregado',color:'#20c477',time:'2 días',phone:'+54 9 261 445-0088',email:'sofia@email.com'},
  {id:7,name:'Valentina López',initials:'VL',service:'Portfolio',status:'Entregado',color:'#ff5d73',time:'3 días',phone:'+54 9 11 5689-3311',email:'valentina@email.com'}
];
let selectedClient = clients[0];
let currentModule = 'inicio';
let brandLinkPending = ['#seguridad-marca','#monitoreo-clientes','#desarrollos'].includes(location.hash) ? location.hash.slice(1) : '';

const money = n => new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(n);
const statusColor = s => ({'En proceso':'#9b5de5','Esperando pago':'#ff8a1f','Entregado':'#35d07f','Nuevo':'#ffd23f','En revisión':'#3b82f6','Pausado':'#ff5d73','Activo':'#35d07f','Pendiente':'#ffb800','Pagado':'#35d07f'})[s] || '#28c2d8';
const kpi = (iconName,label,value,trend,accent) => `<article class="kpi-card" style="--accent:${accent}"><div class="kpi-icon">${TOKEN_ICONS[iconName]?icon(TOKEN_ICONS[iconName]):icon(iconName)}</div><div><small>${label}</small><strong>${value}</strong><span class="trend">${trend}</span></div></article>`;
const panel = (title,body,extra='') => `<section class="panel"><div class="panel-head"><div><h2>${title}</h2>${extra}</div></div>${body}</section>`;

const mainNav=document.getElementById('mainNav');
const sidebar=document.getElementById('sidebar');
const menuToggle=document.getElementById('menuToggle');
const drawerViewport=window.matchMedia('(max-width: 900px)');
let menuItems='';

function nav(){
  const visibleModules=modules.filter(([id])=>window.CVStudioAccess?.canModule(id));
  const menuKey=visibleModules.map(([id])=>id).join(' ');
  if(menuKey!==menuItems){
    mainNav.innerHTML=visibleModules.map(([id,ic,name])=>
      `<button type="button" class="nav-item" data-module="${id}"><span class="nav-icon" aria-hidden="true">${icon(ic)}</span><span>${name}</span></button>`).join('');
    menuItems=menuKey;
  }
  for(const item of mainNav.children){
    const active=item.dataset.module===currentModule;
    if(item.classList.contains('is-active')===active)continue;
    item.classList.toggle('is-active',active);
    if(active)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
}

function setSidebarOpen(open){
  const drawerOpen=drawerViewport.matches&&open;
  sidebar.classList.toggle('is-open',drawerOpen);
  sidebar.inert=drawerViewport.matches&&!drawerOpen;
  menuToggle.setAttribute('aria-expanded',String(drawerOpen));
  menuToggle.setAttribute('aria-label',drawerOpen?'Cerrar menú':'Abrir menú');
}

function openModule(id){
  // Compatibilidad con enlaces antiguos: Producción ahora vive dentro de Clientes.
  if(id==='produccion') id='clientes';
  if(!window.CVStudioAccess?.ready){nav();document.getElementById('appMain').innerHTML='<section class="panel"><h2>Verificando permisos…</h2></section>';return;}
  if(!window.CVStudioAccess.canModule(id)){const fallback='inicio';currentModule=fallback;nav();document.getElementById('pageTitle').textContent='Acceso restringido';document.getElementById('pageSubtitle').textContent='Tu nivel no permite acceder a este módulo.';document.getElementById('appMain').innerHTML='<section class="panel access-denied"><h2>Acceso denegado</h2><p>No tenés permisos para acceder a este módulo.</p><button class="button primary" data-module="inicio">Volver al Inicio</button></section>';document.querySelector('#appMain [data-module="inicio"]')?.addEventListener('click',()=>openModule('inicio'));setSidebarOpen(false);history.replaceState(null,'','#inicio');return;}
  if(['seguridad-marca','monitoreo-clientes','desarrollos'].includes(id)&&currentModule===id&&document.querySelector('#appMain [data-bs-root],#appMain [data-cw-root],#appMain [data-dev-root]')){
    if(sidebar.classList.contains('is-open'))document.getElementById('appMain').focus();
    setSidebarOpen(false);
    return;
  }
  currentModule=id;nav();
  const meta=modules.find(x=>x[0]===id);
  document.getElementById('pageTitle').textContent=meta[2];
  document.getElementById('pageSubtitle').textContent=meta[3];
  const main=document.getElementById('appMain');
  main.dataset.module=id;
  try {
    const renderer=renderers[id];
    if(typeof renderer!=='function')throw new Error('Módulo no disponible: '+id);
    main.innerHTML=replaceIconTokens(renderer());
    main.focus();
    bindModuleActions(id);
  } catch(error) {
    console.error('[CVStudio navegación]',id,error);
    main.innerHTML='<section class="panel access-denied" role="alert"><h2>No se pudo abrir esta sección</h2><p>Se produjo un error en la interfaz de '+(meta?.[2]||'este módulo')+'. Los demás módulos siguen disponibles.</p><p>Recargá la página y, si persiste, informá a administración.</p></section>';
    window.toast?.('No se pudo mostrar '+(meta?.[2]||'la sección')+'. Revisá el error de consola.');
  }
  setSidebarOpen(false);
  history.replaceState(null,'',`#${id}`);
}
let chartUid=0;
function lineSvg(colors=['#9b5de5','#35d07f','#3b82f6']){
  const uid=`chart-${++chartUid}`;
  const labels=['28 Jul','29 Jul','30 Jul','31 Jul','1 Ago','2 Ago','3 Ago'];
  const series=[[22,38,50,61,57,52,91],[11,24,33,43,39,42,55],[4,9,15,25,20,27,37]];
  const width=1000,height=220,padX=18,padY=12;
  const x=i=>padX+((width-padX*2)/(labels.length-1))*i;
  const y=v=>padY+(height-padY*2)-((v/100)*(height-padY*2));
  const path=values=>values.map((v,i)=>`${i?'L':'M'} ${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join(' ');
  return `<div class="chart-premium" aria-label="Gráfico de inversión y resultados">
    <div class="chart-premium-legend">
      <span style="--c:${colors[0]}"><i></i>Principal</span>
      <span style="--c:${colors[1]}"><i></i>Secundario</span>
      <span style="--c:${colors[2]}"><i></i>Comparativo</span>
    </div>
    <div class="chart-premium-body">
      <div class="chart-y-axis"><b>100%</b><b>75%</b><b>50%</b><b>25%</b><b>0%</b></div>
      <div class="chart-premium-plot">
        <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img">
          <defs>
            <linearGradient id="${uid}-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colors[0]}" stop-opacity=".22"/><stop offset="1" stop-color="${colors[0]}" stop-opacity="0"/></linearGradient>
          </defs>
          <g class="chart-premium-grid">${[0,25,50,75,100].map(v=>`<line x1="0" x2="${width}" y1="${y(v)}" y2="${y(v)}"/>`).join('')}</g>
          <path class="chart-premium-area" d="${path(series[0])} L ${x(6)} ${y(0)} L ${x(0)} ${y(0)} Z" fill="url(#${uid}-fill)"/>
          <path class="chart-premium-line main" d="${path(series[0])}" stroke="${colors[0]}"/>
          <path class="chart-premium-line" d="${path(series[1])}" stroke="${colors[1]}"/>
          <path class="chart-premium-line" d="${path(series[2])}" stroke="${colors[2]}"/>
          ${series.map((arr,si)=>arr.map((v,i)=>`<circle class="chart-premium-point" cx="${x(i)}" cy="${y(v)}" r="${si===0?5:4}" fill="${colors[si]}"><title>${labels[i]}: ${v}%</title></circle>`).join('')).join('')}
        </svg>
        <div class="chart-x-axis">${labels.map(l=>`<b>${l}</b>`).join('')}</div>
      </div>
    </div>
  </div>`;
}
function donutChart(value,label,style=''){
  return `<div class="donut donut-hd" style="${style}"><div class="donut-center"><strong>${value}</strong><span>${label}</span></div></div>`;
}

const renderers={
 inicio(){return `<section class="grid kpi-grid">
  ${kpi('💬','Consultas hoy','18','↗ 20% vs ayer','#9b5de5')}${kpi('💵','Ventas hoy','5','↗ 25% vs ayer','#35d07f')}${kpi('📄','Trabajos activos','7','• sin cambios','#3b82f6')}${kpi('✅','Entregados hoy','4','↗ 33% vs ayer','#ffb800')}${kpi('💰','Facturación del mes','$540.000','↗ 18% vs mes anterior','#28c2d8')}
  </section><section class="grid dashboard-layout">
  <section class="panel span-2"><div class="panel-head"><div><h2>Resumen de actividad</h2><p>Consultas, ventas y entregas · últimos 7 días</p></div><button class="button secondary small">Últimos 7 días ▾</button></div>${lineSvg()}</section>
  ${panel('Actividad reciente',`<div class="activity-list">${[
    ['💵','#35d07f','Nuevo pago recibido','CV Profesional · $12.500','08:45'],['💬','#9b5de5','Nueva consulta por WhatsApp','+54 9 11 1234-5678','08:38'],['📄','#3b82f6','Trabajo entregado','CV para María Gómez','08:22'],['✅','#ffb800','Pago confirmado','LinkedIn Completo · $20.000','08:15'],['◉','#ff5d73','Consulta desde Instagram','@cvstudioargentina','07:58']].map(a=>`<div class="activity-item"><span class="activity-dot" style="background:${a[1]}22;color:${a[1]}">${a[0]}</span><div><strong>${a[2]}</strong><small>${a[3]}</small></div><time>${a[4]}</time></div>`).join('')}</div>`)}
  ${panel('Ingresos',`<div class="donut-wrap">${donutChart('$540K','Este mes')}<div class="legend"><span style="--c:#35d07f"><i></i>CV Profesional · $264.000</span><span style="--c:#3b82f6"><i></i>LinkedIn · $152.000</span><span style="--c:#9b5de5"><i></i>Combos · $85.000</span><span style="--c:#ff8a1f"><i></i>Otros · $39.000</span></div></div>`)}
  ${panel('Embudo de ventas',`<div class="funnel"><div class="funnel-row" style="--c:#9b5de5"><span>Consultas</span><b>18</b></div><div class="funnel-row" style="--c:#3b82f6"><span>Interesados</span><b>12</b></div><div class="funnel-row" style="--c:#35d07f"><span>Presupuestos enviados</span><b>8</b></div><div class="funnel-row" style="--c:#ffb800"><span>Ventas confirmadas</span><b>5</b></div></div>`)}
  ${panel('Campañas activas',`<div class="campaign-card"><div class="campaign-head"><span class="platform">${brand('facebook')} Facebook Ads</span><span class="status" style="--c:#35d07f">Activa</span></div><p>14 consultas · costo $463 · gastado $6.480</p></div><div class="campaign-card"><div class="campaign-head"><span class="platform">${brand('whatsapp')} WhatsApp Business</span><span class="status" style="--c:#35d07f">Activo</span></div><p>18 conversaciones · 12 contactos nuevos</p></div><div class="campaign-card"><div class="campaign-head"><span class="platform">${brand('mercadolibre')} Mercado Libre</span><span class="status" style="--c:#35d07f">Activa</span></div><p>1.245 visitas · 9 consultas · 3 ventas</p></div>`)}
  </section>`},

 clientes(){return `<section class="grid clients-layout">
  <section class="panel client-list"><div class="client-list-head"><div class="panel-head"><h2>Clientes</h2><button class="button primary" data-action="new-client">+ Nuevo cliente</button></div><div class="search-box" style="width:100%"><span>⌕</span><input id="clientSearch" placeholder="Buscar cliente..."></div><div class="filters-row"><button class="filter-chip is-active">Todos 18</button><button class="filter-chip">Nuevo 3</button><button class="filter-chip">En proceso 7</button><button class="filter-chip">Esperando pago 3</button><button class="filter-chip">Entregados 5</button></div></div><div class="client-rows" id="clientRows">${clientRows()}</div></section>
  <section class="client-workspace" id="clientWorkspace">${clientWorkspace()}</section></section>`},

 administracion(){return `<section class="grid kpi-grid">${kpi('💲','Facturación del mes','$1.200.000','↗ 24% vs mes anterior','#35d07f')}${kpi('📈','Ingresos cobrados','$1.050.000','↗ 21% vs mes anterior','#3b82f6')}${kpi('📄','Trabajos completados','48','↗ 18% vs mes anterior','#9b5de5')}${kpi('👥','Clientes nuevos','32','↗ 14% vs mes anterior','#ff8a1f')}${kpi('🎯','Ticket promedio','$25.000','↗ 19% vs mes anterior','#ffd23f')}</section><section class="grid admin-grid">
  ${panel('Distribución automática de ingresos',`<div class="donut-wrap">${donutChart('$1.2M','Total','background:conic-gradient(#35d07f 0 60%,#3b82f6 60% 75%,#9b5de5 75% 95%,#ffd23f 95%)')}<div class="legend"><span style="--c:#35d07f"><i></i>Empresa 60% · $720.000</span><span style="--c:#3b82f6"><i></i>Fondo de Crecimiento 15% · $180.000</span><span style="--c:#9b5de5"><i></i>Colaboradores 20% · $240.000</span><span style="--c:#ffd23f"><i></i>Reserva 5% · $60.000</span></div></div>`)}
  ${panel('Fondos y disponibilidad',`<div class="funds"><div class="fund-row"><span>Disponible Empresa</span><b>$720.000</b></div><div class="fund-row"><span>Fondo de Colaboradores</span><b>$240.000</b></div><div class="fund-row"><span>Fondo de Crecimiento</span><b>$180.000</b></div><div class="fund-row"><span>Reserva de Seguridad</span><b>$60.000</b></div></div>`)}
  ${panel('Configuración de distribución',`<div class="slider-row" style="--c:#9b5de5"><span>Colaboradores</span><input data-fund="colab" type="range" min="0" max="40" value="20"><b id="colabValue">20%</b></div><div class="slider-row" style="--c:#3b82f6"><span>Fondo de Crecimiento</span><input data-fund="growth" type="range" min="0" max="40" value="15"><b id="growthValue">15%</b></div><div class="slider-row" style="--c:#ffd23f"><span>Reserva</span><input data-fund="reserve" type="range" min="0" max="20" value="5"><b id="reserveValue">5%</b></div><div class="slider-row" style="--c:#35d07f"><span>Empresa</span><input data-fund="company" type="range" min="20" max="100" value="60"><b id="companyValue">60%</b></div><button class="button primary" data-action="save-funds">Guardar cambios</button>`)}
  <section class="panel span-2"><div class="panel-head"><div><h2>Ingresos y egresos</h2><p>Movimientos del mes</p></div><button class="button secondary small">Ver reporte completo</button></div>${lineSvg(['#35d07f','#ff5d73','#3b82f6'])}</section>
  ${panel('Liquidaciones',`<p class="status" style="--c:#ffd23f">Próxima liquidación: 03/09/2026</p><table class="data-table"><tr><th>Período</th><th>Total</th><th>Estado</th></tr><tr><td>Agosto 2026</td><td>$240.000</td><td><span class="status" style="--c:#ffd23f">Pendiente</span></td></tr><tr><td>Julio 2026</td><td>$215.000</td><td><span class="status" style="--c:#35d07f">Pagado</span></td></tr></table><button class="button secondary" data-action="settlement" style="margin-top:12px;width:100%">Generar liquidación</button>`)}
  <section class="panel span-2"><div class="panel-head"><div><h2>Servicios y precios</h2><p>Los cambios se reflejarán en la web cuando se active la integración real.</p></div><button class="button primary" data-action="edit-prices">Editar precios</button></div><table class="data-table"><tr><th>Servicio</th><th>Precio</th><th>Estado</th></tr>${[['CV Profesional',12000],['CV + LinkedIn',25000],['LinkedIn Profesional',19000],['2 CV Profesionales',20000],['Kit Emprendedor',45000],['Kit + Web',75000]].map(x=>`<tr><td>${x[0]}</td><td>${money(x[1])}</td><td><span class="status" style="--c:#35d07f">Activo</span></td></tr>`).join('')}</table></section>
  ${panel('Colaboradores y comisiones',`<table class="data-table"><tr><th>Colaborador</th><th>Trabajos</th><th>Comisión</th></tr><tr><td>Alejandro</td><td>17</td><td>$46.800</td></tr><tr><td>Sofía</td><td>13</td><td>$34.200</td></tr><tr><td>Federico</td><td>9</td><td>$25.200</td></tr></table>`)}
  </section>`},

 marketing(){const channels=[
  ['facebook','Facebook','$65.000','3,5x','98'],
  ['instagram','Instagram','$28.000','3,1x','56'],
  ['whatsapp','WhatsApp','$22.000','2,9x','45'],
  ['mercadolibre','Mercado Libre','$45.000','2,6x','57']
 ];return `<section class="grid kpi-grid">${kpi('chart','Inversión total','$178.250','99% del fondo asignado','#3b82f6')}${kpi('message','Conversaciones','256','↗ 24% vs mes anterior','#35d07f')}${kpi('file','Ventas generadas','48','↗ 20% vs mes anterior','#9b5de5')}${kpi('dollar','Costo por venta','$3.750','↘ 11% vs mes anterior','#ff8a1f')}${kpi('chart','Retorno (ROI)','3,2x','↗ 16% vs mes anterior','#28c2d8')}</section><section class="grid marketing-grid marketing-grid-premium">
  <section class="panel marketing-fund"><div class="panel-head"><h2>Caja publicitaria · Fondo de Crecimiento</h2></div><div class="donut-wrap">${donutChart('99%','Ejecutado','background:conic-gradient(#35d07f 0 99%,#223654 99%)')}<div class="fund-summary"><small>Asignado este mes</small><strong>$180.000</strong><small>Gastado</small><strong>$178.250</strong><small>Disponible</small><strong class="available">$1.750</strong></div></div><button class="button secondary" style="width:100%;margin-top:10px" data-module-jump="administracion">Configurar porcentaje del fondo</button></section>
  <section class="panel marketing-chart"><div class="panel-head"><div><h2>Inversión vs resultados</h2><p>Rendimiento de los últimos 30 días</p></div><button class="button secondary small">Mensual</button></div>${lineSvg(['#3b82f6','#35d07f','#9b5de5'])}</section>
  <section class="panel marketing-channels-panel"><div class="panel-head"><h2>Rendimiento por canal</h2></div><div class="marketing-channels">${channels.map(x=>`<div class="channel"><div class="channel-brand">${brand(x[0])}<div><h3>${x[1]}</h3><small>${x[4]} conversaciones</small></div></div><div class="channel-metrics"><span><small>Inversión</small><strong>${x[2]}</strong></span><span><small>ROI</small><strong class="trend">${x[3]}</strong></span></div></div>`).join('')}</div></section>
  <section class="panel marketing-campaigns"><div class="panel-head"><h2>Campañas activas</h2></div><div class="campaign-card"><div class="campaign-head"><b class="platform">${brand('facebook')} Facebook · CV Profesional</b><span class="status" style="--c:#35d07f">Activa</span></div><p>$25.000/día · 12 conversiones · ROI 3,8x</p></div><div class="campaign-card"><div class="campaign-head"><b class="platform">${brand('instagram')} Instagram · CV Profesional</b><span class="status" style="--c:#35d07f">Activa</span></div><p>$15.000/día · 6 conversiones · ROI 3,1x</p></div><div class="campaign-card"><div class="campaign-head"><b class="platform">${brand('whatsapp')} WhatsApp · Leads</b><span class="status" style="--c:#35d07f">Activa</span></div><p>$10.000/día · 9 conversiones · ROI 2,7x</p></div><div class="campaign-card"><div class="campaign-head"><b class="platform">${brand('mercadolibre')} Mercado Libre · CV Profesional</b><span class="status" style="--c:#35d07f">Activa</span></div><p>7 conversiones · ROI 2,4x</p></div></section>
  <section class="panel marketing-creatives"><div class="panel-head"><h2>Creatividades recientes</h2></div><div class="creative-grid">${['Tu futuro profesional','Tu CV abre puertas','Profesional, moderno, efectivo'].map((x,i)=>`<div class="creative-card tone-${i}"><b>${x}</b></div>`).join('')}</div><button class="button secondary" style="width:100%;margin-top:9px">+ Nueva creatividad</button></section>
  <section class="panel marketing-activity"><div class="panel-head"><h2>Actividad reciente</h2></div><div class="activity-list"><div class="activity-item"><span class="activity-dot brand-dot">${brand('facebook')}</span><div><strong>Campaña pausada manualmente</strong><small>CV Profesional · Facebook Ads</small></div><time>09:30</time></div><div class="activity-item"><span class="activity-dot money-dot">${icon('dollar')}</span><div><strong>Se utilizaron $5.000</strong><small>Fondo de Crecimiento</small></div><time>09:15</time></div><div class="activity-item"><span class="activity-dot brand-dot">${brand('mercadolibre')}</span><div><strong>Publicación renovada</strong><small>Mercado Libre · Premium</small></div><time>Ayer</time></div></div></section>
  </section>`},

 calendario(){return `<section class="grid kpi-grid">${kpi('📅','Actividades programadas','48','↗ 18% vs mes anterior','#9b5de5')}${kpi('📢','Campañas activas','7','↗ 16% vs mes anterior','#35d07f')}${kpi('⏳','Tareas pendientes','12','↘ 8% vs mes anterior','#ff8a1f')}${kpi('✅','Completadas este mes','36','↗ 22% vs mes anterior','#3b82f6')}${kpi('🎂','Cumpleaños próximos','2','beneficios programados','#ffd23f')}</section><section class="grid calendar-layout"><section class="panel"><div class="panel-head"><div><h2>Agosto 2026</h2><p>Campañas, entregas, tareas y fechas del equipo</p></div><div><button class="button secondary small">‹</button> <button class="button secondary small">Hoy</button> <button class="button secondary small">›</button></div></div><div class="calendar-wrap"><div class="calendar">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(x=>`<div class="day-name">${x}</div>`).join('')}${calendarDays()}</div></div></section><aside class="grid"><section class="panel"><div class="panel-head"><h2>Próximas actividades</h2></div><div class="simple-list"><div class="list-item">🔵 Campaña Facebook Ads <small style="margin-left:auto">Mañana</small></div><div class="list-item">🟣 Post Instagram <small style="margin-left:auto">11:00</small></div><div class="list-item">🟢 Mensaje WhatsApp <small style="margin-left:auto">Miércoles</small></div><div class="list-item">🟡 Publicación Mercado Libre <small style="margin-left:auto">Viernes</small></div></div></section><section class="panel"><div class="panel-head"><h2>Equipo</h2></div><div class="simple-list"><div class="list-item">🎂 Cumpleaños Alejandro <span class="status" style="--c:#ffd23f;margin-left:auto">14 Ago</span></div><div class="list-item">🏖 Día libre Alejandro <span class="status" style="--c:#35d07f;margin-left:auto">Programado</span></div><div class="list-item">💰 Liquidaciones <span class="status" style="--c:#9b5de5;margin-left:auto">3 Sep</span></div></div></section></aside></section>`},

 plantillas(){return `<section class="grid kpi-grid">${kpi('▤','Total plantillas','68','plantillas activas','#ffd23f')}${kpi('📄','CV Profesionales','24','diseños aprobados','#35d07f')}${kpi('in','LinkedIn','12','plantillas','#3b82f6')}${kpi('▣','Combos','18','plantillas','#9b5de5')}${kpi('◫','Otros servicios','14','logos, banners y portfolios','#ff8a1f')}</section><section class="panel"><div class="panel-head"><div><h2>Biblioteca de plantillas</h2><p>Diseños oficiales de CVStudio listos para asignar a producción.</p></div><button class="button primary" data-action="new-template">+ Nueva plantilla</button></div><div class="filters-row" style="margin-bottom:14px"><button class="filter-chip is-active">Todas 68</button><button class="filter-chip">CV Profesionales 24</button><button class="filter-chip">LinkedIn 12</button><button class="filter-chip">Combos 18</button><button class="filter-chip">Portfolios 8</button></div><div class="grid template-grid">${templateCards()}</div></section>`},

 archivos(){return `<section class="grid kpi-grid">${kpi('📄','Total archivos','1.248','↗ 18% vs mes anterior','#9b5de5')}${kpi('📁','Carpetas','86','↗ 12% vs mes anterior','#35d07f')}${kpi('🖼','Imágenes','642','↗ 20% vs mes anterior','#ff8a1f')}${kpi('▧','Documentos','428','↗ 15% vs mes anterior','#3b82f6')}${kpi('☁','Espacio disponible','15,8 GB','68% utilizado','#28c2d8')}</section><section class="grid files-layout"><section class="panel"><div class="panel-head"><div><h2>Archivos</h2><p>Datos simulados para auditar la experiencia del módulo.</p></div><div><button class="button primary" data-action="upload-file">+ Subir archivo</button> <button class="button secondary">Nueva carpeta</button></div></div><table class="data-table"><tr><th>Nombre</th><th>Carpeta</th><th>Tipo</th><th>Tamaño</th><th>Subido por</th><th>Fecha</th></tr>${[['Manual de identidad CVStudio.pdf','Documentos / Manuales','PDF','2.4 MB','pablexe','31/08'],['Brief - Cliente Johana.docx','Clientes / Johana','DOCX','128 KB','Alejandro','31/08'],['Reporte Ventas Agosto.xlsx','Administración / Reportes','XLSX','98 KB','pablexe','31/08'],['Banner Facebook CVStudio.png','Marketing / Creatividades','PNG','1.2 MB','Valentina','31/08'],['CV Original - María.pdf','Clientes / María','PDF','512 KB','pablexe','30/08'],['Plantillas CV - Pack Premium.zip','Plantillas','ZIP','45.3 MB','pablexe','30/08']].map(x=>`<tr><td><b>${x[0]}</b></td><td>${x[1]}</td><td><span class="status" style="--c:#3b82f6">${x[2]}</span></td><td>${x[3]}</td><td>${x[4]}</td><td>${x[5]}</td></tr>`).join('')}</table></section><aside class="grid"><section class="panel"><div class="panel-head"><h2>Almacenamiento</h2></div><div class="storage-ring"></div><p style="text-align:center;color:var(--muted)">34,2 GB usados de 50 GB</p></section><section class="panel"><div class="panel-head"><h2>Carpetas principales</h2></div><div class="simple-list"><div class="list-item">📁 Clientes <b style="margin-left:auto">15</b></div><div class="list-item">📁 Producción <b style="margin-left:auto">12</b></div><div class="list-item">📁 Marketing <b style="margin-left:auto">9</b></div><div class="list-item">📁 Administración <b style="margin-left:auto">8</b></div><div class="list-item">📁 Plantillas <b style="margin-left:auto">6</b></div></div></section></aside></section>`},

 integraciones(){const list=[['Facebook Ads','Publicidad','pablexe@cvstudio.com.ar','facebook'],['Instagram Business','Redes sociales','@cvstudioargentina','instagram'],['WhatsApp Business','Mensajería','+54 9 3476 58-XXXX','whatsapp'],['Mercado Libre','Marketplace','CVStudio Argentina','mercadolibre'],['Resend','Email','cvstudio@resend.com','resend'],['Mercado Pago','Pagos','cvstudio.ar','mercadopago'],['Google Analytics 4','Analítica','G-XXXXXXXX','googleanalytics'],['Supabase','Base de datos','Proyecto CVStudio','supabase']];return `<section class="grid kpi-grid">${kpi('file','Integraciones activas','8','100% del total','#3b82f6')}${kpi('link','Servicios conectados','8','todos funcionando','#35d07f')}${kpi('shield','Errores detectados','0','Excelente','#9b5de5')}${kpi('refresh','Sincronizaciones hoy','24','última 10:45','#ffd23f')}${kpi('database','Datos sincronizados','12.548','este mes','#28c2d8')}</section><section class="grid integrations-layout"><section class="panel"><div class="panel-head"><div><h2>Mis integraciones</h2><p>Conexiones simuladas. No se modifican credenciales reales.</p></div><button class="button primary" data-action="new-integration">+ Nueva integración</button></div>${list.map(x=>`<div class="integration-row"><span class="service-logo service-${x[3]}">${brand(x[3])}</span><div><strong>${x[0]}</strong><small>${x[1]}</small></div><span class="status" style="--c:#35d07f">Conectado</span><span>${x[2]}</span><small class="sync-time">Hoy 10:45</small><button class="icon-action" data-action="integration-detail" aria-label="Configurar ${x[0]}" title="Configurar">${icon('settings')}</button></div>`).join('')}</section><aside class="grid integrations-aside"><section class="panel"><div class="panel-head"><h2>Resumen</h2></div><div class="donut-wrap">${donutChart('8','Conectadas','background:conic-gradient(#35d07f 0 100%)')}</div><p class="status" style="--c:#35d07f;width:100%;justify-content:center;margin-top:12px">Todas funcionan correctamente</p></section><section class="panel"><div class="panel-head"><h2>Configuración global</h2></div><div class="simple-list"><div class="list-item">${icon('lock')} Tokens y credenciales</div><div class="list-item">${icon('refresh')} Webhooks</div><div class="list-item">${icon('refresh')} Sincronizaciones</div><div class="list-item">${icon('layers')} Logs de integración</div></div></section></aside></section>`},

 colaboradores(){return window.CVStudioCollaborators?window.CVStudioCollaborators.render():`<section class="panel"><h2>Colaboradores</h2><p>Cargando módulo...</p></section>`},

 'generador-url'(){return `<section class="grid kpi-grid">${kpi('⌁','URLs activas','24','espacios publicados','#9b5de5')}${kpi('👁','Visitas este mes','3.482','↗ 26% vs mes anterior','#3b82f6')}${kpi('⬇','Descargas','816','archivos entregados','#35d07f')}${kpi('🔒','Espacios protegidos','18','con contraseña','#ffd23f')}${kpi('⚡','Disponibilidad','100%','operativo','#28c2d8')}</section><section class="grid url-grid"><section class="panel"><div class="panel-head"><div><h2>Espacios de clientes</h2><p>Creá, personalizá, activá y compartí cada URL.</p></div><button class="button primary" data-action="new-url">+ Generar nueva URL</button></div><div class="grid">${[['María Gómez','maria-gomez','Portfolio Clásico','Activo'],['Juana Pérez','juana-perez','LENS Fotografía','Activo'],['Laura Fernández','laura-fernandez','CV + LinkedIn','Activo'],['Rodrigo Sánchez','rodrigo-sanchez','TECH','Borrador']].map(x=>`<article class="url-card"><div style="display:flex;justify-content:space-between"><strong>${x[0]}</strong><span class="status" style="--c:${x[3]==='Activo'?'#35d07f':'#ffd23f'}">${x[3]}</span></div><span class="url-address">https://cvstudio.com.ar/${x[1]}</span><small style="color:var(--muted)">${x[2]} · creada 10/08/2026</small><div><button class="button secondary small" data-action="copy-url">Copiar</button> <button class="button secondary small" data-action="url-settings">Configurar</button></div></article>`).join('')}</div></section><section class="panel"><div class="panel-head"><div><h2>Configuración del espacio</h2><p>Vista previa funcional para la auditoría.</p></div></div><div style="height:270px;border-radius:14px;background:radial-gradient(circle at 50% 40%,rgba(155,93,229,.35),transparent 35%),linear-gradient(145deg,#101a2c,#050b13);border:1px solid var(--line);display:grid;place-items:center;text-align:center;padding:20px"><div><div class="brand-mark" style="margin:auto">CV</div><h2>María Gómez</h2><p style="color:var(--muted)">CV Profesional · Espacio privado</p><button class="button primary">Ver trabajo</button></div></div><div class="form-grid" style="margin-top:14px"><label>Plantilla<select><option>Portfolio Clásico</option><option>LENS</option><option>TECH</option></select></label><label>Color principal<input type="color" value="#9b5de5"></label><label>Contraseña<select><option>Opcional</option><option>Obligatoria</option></select></label><label>Permitir descargas<select><option>Sí</option><option>No</option></select></label></div><button class="button primary" style="width:100%;margin-top:14px" data-action="save-url">Guardar configuración</button></section></section>`},

 evaluaciones(){return window.CVStudioEvaluations?window.CVStudioEvaluations.render():`<section class="panel"><h2>Entrevistas y simulacros</h2><p>Cargando módulo...</p></section>`},
 configuracion(){return (window.CVStudioSettings?.render() || `<section class="panel"><h2>Configuración</h2><p>Cargando módulo...</p></section>`) + (window.CVStudioSeasonCampaign?.render() || '')}
};

function clientRows(){return clients.map(c=>`<div class="client-row ${c.id===selectedClient.id?'is-active':''}" data-client-id="${c.id}"><span class="client-avatar" style="background:${c.color}">${c.initials}</span><div><strong>${c.name}</strong><small>${c.service}</small></div><div style="text-align:right"><span class="status" style="--c:${statusColor(c.status)}">${c.status}</span><small style="display:block;color:var(--muted);margin-top:5px">${c.time}</small></div></div>`).join('')}
function clientWorkspace(){const c=selectedClient;const demoPrices={'CV Profesional':'$12.500','LinkedIn Completo':'$20.000','Combo 2 CV Profesionales':'$20.000','Combo CV + LinkedIn':'$28.000'};return `<section class="panel client-summary"><div class="client-header"><span class="client-avatar" style="background:${c.color}">${c.initials}</span><div style="flex:1"><div class="client-name-line"><h2>${c.name}</h2><span class="status" style="--c:#35d07f">Cliente activo</span></div><div class="meta"><span>${brand('whatsapp')} ${c.phone}</span><span>${icon('message')} ${c.email}</span><span>${icon('link')} Buenos Aires, Argentina</span></div></div><button class="button secondary" data-action="edit-client">Editar datos</button></div><div class="flow"><div class="flow-step done">1. Consulta</div><div class="flow-step done">2. Formulario</div><div class="flow-step active">3. Pago</div><div class="flow-step">4. Producción</div><div class="flow-step">5. Entrega</div></div></section><section class="grid action-grid"><button class="action-card" data-action="open-whatsapp"><span>${brand('whatsapp')}</span>Abrir WhatsApp</button><button class="action-card" data-action="send-form"><span>${icon('file')}</span>Enviar formulario</button><button class="action-card" data-action="register-payment"><span>${icon('dollar')}</span>Registrar pago</button><button class="action-card" data-action="change-status"><span>${icon('refresh')}</span>Cambiar estado</button><button class="action-card" data-action="deliver-work"><span>${icon('upload')}</span>Entregar trabajo</button><button class="action-card" data-action="more-actions"><span>${icon('settings')}</span>Más acciones</button></section><section class="grid client-detail-grid"><section class="panel conversation"><div class="panel-head"><h2>Conversación</h2><button class="button secondary small" data-action="open-whatsapp">${brand('whatsapp')} Ver en WhatsApp</button></div><div class="messages"><div class="message"><b>${c.name}</b><p>Hola, quería consultar por el servicio de ${c.service}.</p><small>09:12</small></div><div class="message out"><b>CVStudio</b><p>¡Hola! Para avanzar necesitamos algunos datos. ¿Te enviamos el formulario?</p><small>09:13</small></div><div class="message"><b>${c.name}</b><p>Sí, por favor.</p><small>09:14</small></div></div><div class="composer"><input aria-label="Escribir mensaje" placeholder="Escribir mensaje..."><button class="composer-send" data-action="send-message" aria-label="Enviar mensaje">${icon('upload')}</button></div></section><section class="panel service-files"><div class="panel-head"><h2>Servicio</h2></div><h3>${c.service}</h3><p class="muted-label">Precio actual</p><h2>${demoPrices[c.service]||'$12.500'}</h2><hr><div class="panel-head"><h2>Archivos</h2><button class="button secondary small" data-action="upload-file">${icon('upload')} Subir</button></div><div class="file-list"><div class="file"><span class="file-icon">${icon('file')}</span><div><strong>Formulario CV.pdf</strong><small>PDF · 245 KB</small></div></div><div class="file"><span class="file-icon">${icon('file')}</span><div><strong>CV_Original.pdf</strong><small>PDF · 512 KB</small></div></div><div class="file"><span class="file-icon">${icon('file')}</span><div><strong>Foto_Perfil.jpg</strong><small>JPG · 1.2 MB</small></div></div></div></section><section class="panel client-notes"><div class="panel-head"><h2>Estado actual</h2></div><span class="status" style="--c:${statusColor(c.status)}">${c.status}</span><p class="muted-label">Responsable</p><strong>pablexe</strong><hr><div class="panel-head"><h2>Notas internas</h2><button class="button secondary small">Ver todas</button></div><p class="note-copy">Cliente cordial. Priorizar experiencia laboral y habilidades técnicas.</p></section></section>`}
function calendarDays(){const events={1:['🟢 WhatsApp','--c:#35d07f'],3:['🔵 Publicación FB','--c:#3b82f6'],4:['🟣 Post Instagram','--c:#e1306c'],5:['🟢 Mensaje masivo','--c:#35d07f'],6:['🔵 Campaña FB Ads','--c:#3b82f6'],7:['🟡 Mercado Libre','--c:#ffd23f'],9:['📊 Reporte semanal','--c:#9b5de5'],11:['🟣 Post Instagram','--c:#e1306c'],14:['🎂 Cumpleaños Alejandro','--c:#ffd23f'],15:['🏖 Día libre Alejandro','--c:#35d07f'],20:['🔵 Campaña FB Ads','--c:#3b82f6'],21:['🟢 WhatsApp','--c:#35d07f'],27:['🟣 Post Instagram','--c:#e1306c'],31:['💰 Cierre mensual','--c:#ff8a1f']};return Array.from({length:35},(_,i)=>{const d=i-4;const valid=d>0&&d<=31;const ev=events[d];return `<div class="calendar-day"><b style="color:${valid?'var(--text)':'var(--muted)'}">${valid?d:(d<=0?27+d: d-31)}</b>${valid&&ev?`<div class="cal-event" style="${ev[1]}">${ev[0]}</div>`:''}</div>`}).join('')}
function templateCards(){const items=[['Elegante Minimalista','CV Profesional',false],['Moderno Azul','CV Profesional',false],['Profesional Beige','CV Profesional',false],['Creativo Claro','CV Profesional',false],['Premium Dark','CV Profesional',true],['LinkedIn Ejecutivo','LinkedIn',false],['Combo CV + LinkedIn','Combo',false],['Portfolio Fotografía','Portfolio',true]];return items.map((x,i)=>`<article class="panel template-card"><div class="template-preview ${x[2]?'dark':''}"><div class="cv-sheet"><div><div class="photo"></div><div class="cv-lines">${'<i></i>'.repeat(8)}</div></div><div><h4>${x[0]}</h4><div class="cv-lines">${'<i></i>'.repeat(14)}</div></div></div></div><div class="template-meta"><strong>${x[0]}</strong><small style="display:block;color:var(--muted);margin-top:4px">${x[1]}</small><div class="template-actions"><div><button class="button secondary small" data-action="preview-template">👁</button> <button class="button secondary small">✎</button></div><span class="toggle"></span></div></div></article>`).join('')}
function settingsCards(){const cards=[
 ['Empresa','🏢',[['Datos de la empresa','CVStudio Argentina'],['Logo e identidad','Configurado'],['WhatsApp principal','Activo'],['Alias de cobro','cvstudio.ar'],['Horario','09:00 a 22:00']],'#9b5de5'],
 ['Inteligencia Artificial','🤖',[['ChatGPT','Configurado para futuro'],['OpenAI API','Pendiente'],['Prompts oficiales','Por diseñar'],['Límite mensual','Sin configurar'],['Integración panel','Planificada']],'#28c2d8'],
 ['Estado del Sistema','🌐',[['Dominio','cvstudio.com.ar'],['Cloudflare','Activo'],['GitHub Pages','Activo'],['Supabase','Free'],['Mercado Pago','Activo']],'#3b82f6'],
 ['Integraciones','🔗',[['API Keys','Protegidas'],['Webhooks','Configurables'],['Credenciales','Privadas'],['Logs','Activos'],['Documentación','Disponible']],'#9b5de5'],
 ['Respaldos','🗄',[['Último respaldo','Hoy 03:15'],['Próximo','Mañana 03:15'],['Frecuencia','Diaria'],['Retención','7 días'],['Plan automático','Futuro']],'#3b82f6'],
 ['Reglas Administrativas','💰',[['Colaboradores','20%'],['Fondo de Crecimiento','15%'],['Reserva','5%'],['Empresa','60%'],['Liquidaciones','Día 3']],'#ffd23f'],
 ['Beneficios e Incentivos','🎁',[['Cumpleaños','Activo'],['Porcentaje extra','+7%'],['Día libre','Activo'],['Bonificaciones','Configurable'],['Incentivos','Configurable']],'#ff5d73'],
 ['Seguridad','🔒',[['Usuarios conectados','3'],['Dispositivos','5'],['Doble autenticación','Activa'],['Historial','Disponible'],['Políticas','Configuradas']],'#ffb800'],
 ['Licencias y Planes','▧',[['cvstudio.com.ar','Anual · vence 15/08/2027'],['ChatGPT Plus','Activo'],['OpenAI API','Por consumo'],['Supabase','Free'],['Cloudflare','Free']],'#35d07f'],
 ['Diagnóstico del Sistema','📊',[['Conectividad','OK'],['Base de datos','OK'],['APIs externas','OK'],['Almacenamiento','OK'],['Rendimiento','OK']],'#3b82f6'],
 ['Preferencias Generales','⚙',[['Zona horaria','Buenos Aires'],['Idioma','Español'],['Moneda','ARS'],['Formato fecha','DD/MM/YYYY'],['Notificaciones','Configurables']],'#d1d5db'],
 ['Logs y Auditoría','☷',[['Acciones administrativas','Registradas'],['Cambios','Registrados'],['Eventos','Registrados'],['Errores','Monitoreados'],['Historial','Disponible']],'#ffd23f']
 ];return cards.map(c=>`<section class="panel settings-card" style="--c:${c[3]}"><div class="panel-head"><div><h2>${c[1]} ${c[0]}</h2></div></div><ul>${c[2].map(x=>`<li><span>${x[0]}</span><strong>${x[1]}</strong></li>`).join('')}</ul><button class="button secondary" style="width:100%;margin-top:12px" data-action="settings-detail">Gestionar</button></section>`).join('')}

function bindModuleActions(id){
  document.querySelectorAll('[data-module-jump]').forEach(b=>b.onclick=()=>openModule(b.dataset.moduleJump));
  document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>handleAction(b.dataset.action,b));
  if(id==='clientes'){
    document.querySelectorAll('[data-client-id]').forEach(r=>r.onclick=()=>{selectedClient=clients.find(c=>c.id==r.dataset.clientId);document.getElementById('clientRows').innerHTML=clientRows();document.getElementById('clientWorkspace').innerHTML=clientWorkspace();bindModuleActions('clientes')});
    const search=document.getElementById('clientSearch');if(search)search.oninput=()=>{const q=search.value.toLowerCase();document.getElementById('clientRows').innerHTML=clients.filter(c=>(c.name+c.service+c.status).toLowerCase().includes(q)).map(c=>`<div class="client-row" data-client-id="${c.id}"><span class="client-avatar" style="background:${c.color}">${c.initials}</span><div><strong>${c.name}</strong><small>${c.service}</small></div><span class="status" style="--c:${statusColor(c.status)}">${c.status}</span></div>`).join('');bindModuleActions('clientes')}
  }
  document.querySelectorAll('input[data-fund]').forEach(i=>i.oninput=()=>document.getElementById(`${i.dataset.fund}Value`).textContent=`${i.value}%`);
  if(id==='configuracion'){
    const main=document.getElementById('appMain');
    window.CVStudioSettings?.bind(main);
    window.CVStudioSeasonCampaign?.bind(main);
  }
  if(id==='colaboradores')window.CVStudioCollaborators?.bind(document.getElementById('appMain'));
  if(id==='evaluaciones')window.CVStudioEvaluations?.bind(document.getElementById('appMain'));
  if(id==='monitoreo-clientes')window.CVStudioClientProjects?.bind(document.getElementById('appMain'));
  if(id==='desarrollos')window.CVStudioDevelopments?.bind(document.getElementById('appMain'));
  if(id==='seguridad-marca')window.CVStudioBrandSecurity?.bind(document.getElementById('appMain'));
}

function handleAction(action,el){
 if(!window.CVStudioAccess?.canAction(action)){toast('No tenés permisos para esta acción.');return;}
 const simple={
  'save-funds':'Distribución guardada en el prototipo.','save-url':'Configuración del espacio guardada.','send-message':'Mensaje simulado enviado.','copy-url':'URL copiada al portapapeles.','deliver-work':'Trabajo marcado para entrega.','change-status':'Estado actualizado en modo prueba.','register-payment':'Pago registrado en modo prueba.','upload-file':'Selector de archivos preparado para la siguiente etapa.','audit':'Auditoría simulada completada: todos los servicios operativos.','preview-template':'Vista previa de plantilla abierta.','open-whatsapp':'En producción abrirá WhatsApp Business.','settlement':'Liquidación de prueba generada.'};
 if(simple[action]){toast(simple[action]);return}
 const modals={
  'new-client':modalNewClient,'send-form':modalSendForm,'new-job':modalNewJob,'edit-prices':modalPrices,'new-template':modalTemplate,'new-integration':modalIntegration,'new-collaborator':modalCollaborator,'new-url':modalUrl,'settings-detail':modalSettings,'job-detail':modalJob,'collab-detail':modalCollaboratorDetail,'url-settings':modalUrl,'integration-detail':modalIntegration,'edit-client':modalEditClient,'more-actions':modalMore
 };
 if(modals[action])openModal(modals[action]()); else toast('Acción disponible en el prototipo.');
}
function openModal(html){document.getElementById('modalContent').innerHTML=html;document.getElementById('appModal').hidden=false;document.body.style.overflow='hidden';document.querySelectorAll('[data-modal-submit]').forEach(b=>b.onclick=()=>{const form=b.closest('[data-template-form]');if(form){const name=form.querySelector('[name="templateName"]')?.value.trim();const category=form.querySelector('[name="templateCategory"]')?.value;const url=form.querySelector('[name="templateUrl"]')?.value.trim();if(!name||!url){toast('Completá el nombre y el enlace de Canva.');return}try{new URL(url)}catch(_){toast('Ingresá un enlace válido de Canva.');return}window.dispatchEvent(new CustomEvent('cvstudio:create-template',{detail:{name,category,url}}));return}closeModal();toast('Cambios guardados en modo prueba.')})}
function closeModal(){const modal=document.getElementById('appModal');if(modal.dataset.locked==='true')return;modal.hidden=true;document.body.style.overflow=''}
function modalWrap(title,desc,fields,button='Guardar'){return `<h2 id="modalTitle">${title}</h2><p style="color:var(--muted)">${desc}</p><div class="form-grid">${fields}</div><div class="modal-actions"><button class="button secondary" data-close-modal>Cancelar</button><button class="button primary" data-modal-submit>${button}</button></div>`}
const field=(l,t='text',v='')=>`<label>${l}<input type="${t}" value="${v}"></label>`;
function modalNewClient(){return modalWrap('Nuevo cliente','Ingresá únicamente nombre, apellido y WhatsApp. El cliente completará el resto desde su formulario.',field('Nombre y apellido')+field('WhatsApp'),'Crear cliente')}
function modalSendForm(){return modalWrap('Enviar formulario','Seleccioná la plantilla de formulario y generá el enlace personalizado.',`<label>Cliente<input value="${selectedClient.name}" disabled></label><label>Formulario<select><option>CV Profesional</option><option>LinkedIn</option><option>Logo</option><option>Flyer</option><option>Banner</option><option>Portfolio</option></select></label><label style="grid-column:1/-1">Mensaje<textarea rows="4">¡Hola! Completá este formulario para que podamos comenzar con tu servicio.</textarea></label>`,'Generar y copiar enlace')}
function modalNewJob(){return modalWrap('Nuevo trabajo','Asigná un trabajo a producción.',field('Cliente')+`<label>Servicio<select><option>CV Profesional</option><option>LinkedIn</option><option>Portfolio</option></select></label><label>Responsable<select><option>pablexe</option><option>Alejandro</option><option>Valentina</option></select></label>`+field('Fecha estimada','date'),'Crear trabajo')}
function modalPrices(){return modalWrap('Editar precios','Los cambios son demostrativos y no afectan la web real.',field('CV Profesional','number','12000')+field('LinkedIn','number','19000')+field('Combo CV + LinkedIn','number','25000')+field('2 CV Profesionales','number','20000'),'Guardar precios')}
function modalTemplate(){return `<div data-template-form><h2 id="modalTitle">Nueva plantilla</h2><p style="color:var(--muted)">Registrá una plantilla oficial de CVStudio.</p><div class="form-grid"><label>Nombre<input name="templateName" type="text" autocomplete="off"></label><label>Categoría<select name="templateCategory"><option>CV Profesional</option><option>LinkedIn</option><option>Combo</option><option>Portfolio</option></select></label><label style="grid-column:1/-1">Enlace de Canva<input name="templateUrl" type="url" placeholder="https://www.canva.com/..."></label></div><div class="modal-actions"><button class="button secondary" data-close-modal>Cancelar</button><button class="button primary" data-modal-submit>Crear plantilla</button></div></div>`}
function modalIntegration(){return modalWrap('Gestionar integración','En la etapa operativa esta pantalla manejará credenciales y pruebas de conexión.',field('Nombre del servicio')+field('Identificador')+`<label>Estado<select><option>Conectado</option><option>Pendiente</option><option>Desconectado</option></select></label>`,'Guardar integración')}
function modalCollaborator(){return modalWrap('Nuevo colaborador','Creá el acceso corporativo y las reglas del colaborador.',field('Nombre y apellido')+field('Usuario corporativo','email','nombre@cvstudio.com.ar')+field('Fecha de nacimiento','date')+field('Fecha de ingreso','date')+`<label>Rol<select><option>Editor</option><option>Redactor</option><option>Diseñador</option><option>Coordinador</option></select></label>`+field('Comisión base (%)','number','15')+field('Contraseña temporal','password'),'Crear colaborador')}
function modalCollaboratorDetail(){return modalWrap('Perfil del colaborador','Historial y configuración individual.',field('Nombre','text','Alejandro Rojas')+field('Usuario','email','alejandro@cvstudio.com.ar')+field('Fecha de nacimiento','date','1998-08-14')+field('Fecha de ingreso','date','2026-07-01')+field('Comisión base (%)','number','15')+field('Beneficio cumpleaños (%)','number','7'),'Guardar cambios')}
function modalUrl(){return modalWrap('Generar URL','Creá el espacio personalizado del cliente.',field('Cliente','text',selectedClient.name)+field('Slug','text','maria-gomez')+`<label>Plantilla<select><option>Portfolio Clásico</option><option>LENS</option><option>TECH</option></select></label>`+field('Contraseña opcional','password')+`<label>Permitir descargas<select><option>Sí</option><option>No</option></select></label>`,'Generar URL')}
function modalSettings(){return modalWrap('Configuración del módulo','Esta opción se conectará a la configuración real durante el desarrollo operativo.',field('Nombre de referencia')+`<label>Estado<select><option>Activo</option><option>Pendiente</option></select></label>`,'Guardar')}
function modalJob(){return modalWrap('Detalle del trabajo','Actualizá el progreso y los archivos asociados.',field('Cliente','text','María Gómez')+field('Progreso (%)','number','60')+`<label>Etapa<select><option>Redacción</option><option>Diseño</option><option>Revisión</option><option>Entregado</option></select></label>`+field('Entrega estimada','date','2026-08-05'),'Actualizar')}
function modalEditClient(){return modalWrap('Editar cliente','Actualizá los datos básicos.',field('Nombre','text',selectedClient.name)+field('WhatsApp','text',selectedClient.phone)+field('Correo','email',selectedClient.email)+field('Servicio','text',selectedClient.service),'Guardar')}
function modalMore(){return `<h2 id="modalTitle">Más acciones</h2><p style="color:var(--muted)">Accesos menos frecuentes.</p><div class="grid" style="grid-template-columns:1fr 1fr"><button class="action-card">Agregar nota</button><button class="action-card">Generar URL</button><button class="action-card">Reasignar colaborador</button><button class="action-card">Archivar cliente</button></div>`}
function toast(msg){const t=document.createElement('div');t.className='toast';t.textContent=msg;document.getElementById('toastRegion').appendChild(t);setTimeout(()=>t.remove(),3200)}

document.addEventListener('click',e=>{if(e.target.matches('[data-close-modal]'))closeModal()});
mainNav.addEventListener('click',event=>{
  const option=event.target.closest('button[data-module]');
  if(option)openModule(option.dataset.module);
});
menuToggle.addEventListener('click',()=>{
  const opening=!sidebar.classList.contains('is-open');
  setSidebarOpen(opening);
  if(opening)(mainNav.querySelector('[aria-current="page"]')||mainNav.firstElementChild)?.focus();
});
function closeSidebarAndRestoreFocus(){
  setSidebarOpen(false);
  menuToggle.focus();
}
document.getElementById('menuClose')?.addEventListener('click',closeSidebarAndRestoreFocus);
drawerViewport.addEventListener('change',()=>setSidebarOpen(false));
setSidebarOpen(false);
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&sidebar.classList.contains('is-open')){
    closeSidebarAndRestoreFocus();
  }
});
document.getElementById('globalSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){toast(`Búsqueda de prueba: ${e.target.value||'sin término'}`)}});
document.getElementById('quickActions').onclick=()=>{if(!window.CVStudioAccess?.owner)return;openModal(`<h2 id="modalTitle">Acciones rápidas</h2><p style="color:var(--muted)">Elegí una acción frecuente.</p><div class="grid" style="grid-template-columns:1fr 1fr"><button class="action-card" data-modal-submit>+ Nuevo cliente</button><button class="action-card" data-modal-submit>+ Registrar pago</button><button class="action-card" data-modal-submit>+ Nuevo trabajo</button><button class="action-card" data-modal-submit>+ Generar URL</button></div>`);}
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();document.getElementById('globalSearch').focus()}if(e.key==='Escape')closeModal()});

renderers['asistente-ia']=()=>window.CVStudioCVAI?.render?.() || '<section class="panel"><h2>Asistente CV</h2><p>Recargá para abrir el módulo.</p></section>';
renderers['monitoreo-clientes']=()=>window.CVStudioClientProjects.render();
renderers['desarrollos']=()=>window.CVStudioDevelopments.render();
renderers['seguridad-marca']=()=>window.CVStudioBrandSecurity.render();
document.addEventListener('cvstudio:brand-access',()=>{
  nav();
  if(brandLinkPending&&window.CVStudioAccess.canModule(brandLinkPending)&&currentModule==='inicio')openModule(brandLinkPending);
  brandLinkPending=false;
});
document.addEventListener('cvstudio:access-ready',()=>{
  const quick=document.getElementById('quickActions');
  const requested=location.hash.slice(1);
  if(quick)quick.hidden=!window.CVStudioAccess.owner;
  if(modules.some(([id])=>id===requested)&&window.CVStudioAccess.canModule(requested))currentModule=requested;
  if(!window.CVStudioAccess.canModule(currentModule))currentModule=modules.find(([id])=>window.CVStudioAccess.canModule(id))?.[0]||'inicio';
  openModule(currentModule);
});
window.addEventListener('hashchange',()=>{
  const requested=location.hash.slice(1);
  if(window.CVStudioAccess.ready&&modules.some(([id])=>id===requested))openModule(requested);
});
nav();openModule(location.hash.slice(1)&&modules.some(x=>x[0]===location.hash.slice(1))?location.hash.slice(1):'inicio');

window.openModal=openModal;window.closeModal=closeModal;window.openModule=openModule;window.toast=toast;
