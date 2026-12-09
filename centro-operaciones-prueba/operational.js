/* Centro de Operaciones CVStudio — capa funcional Clientes visual v1.4.52 recuperación de firmas heredadas
   Persistencia local con sincronización normalizada en Supabase staging.
   No modifica Mercado Pago, Meta ni el panel /admin actual. */
(() => {
  'use strict';

  const STORE_KEY = 'cvstudio_ops_operational_v2';
  const SERVICE_DEFAULTS = {
    'CV Express': 6000,
    'CV Básico': 6500,
    'CV Estándar': 7500,
    'CV Avanzado': 10500,
    'CV Profesional': 12500,
    'CV Freelance': 15000,
    'LinkedIn Completo': 20000,
    'Combo 2 CV Profesionales': 20000,
    'Combo CV + LinkedIn': 28000,
    'Preparación para entrevistas': 10000,
    'Kit Emprendedor': 35000,
    'Kit Emprendedor + Web': 80000,
    'Web de presentación — Pantalla única':85000,
    'Web de presentación + Panel administrativo básico':105000,
    'Web avanzada con catálogo y panel administrativo':140000,
    'Web completa con Tiendanube':195000
  };
  const PRODUCT_SERVICE_NAMES = Object.freeze({
    'cv-express':'CV Express','cv-basico':'CV Básico','cv-estandar':'CV Estándar','cv-avanzado':'CV Avanzado',
    'cv-profesional':'CV Profesional','cv-freelance':'CV Freelance','linkedin':'LinkedIn Completo',
    'combo-2-cv':'Combo 2 CV Profesionales','combo-cv-linkedin':'Combo CV + LinkedIn','entrevistas':'Preparación para entrevistas',
    'kit-emprendedor':'Kit Emprendedor','kit-web':'Kit Emprendedor + Web', 'web-basica':'Web de presentación — Pantalla única', 'web-panel':'Web de presentación + Panel administrativo básico', 'web-catalogo':'Web avanzada con catálogo y panel administrativo', 'web-tienda':'Web completa con Tiendanube'
  });
  const serviceToken = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9+]+/g,' ').trim().replace(/\s+/g,' ');
  const SERVICE_ALIASES = new Map([
    ['cv express','CV Express'],['express','CV Express'],['cv basico','CV Básico'],['basico','CV Básico'],
    ['cv estandar','CV Estándar'],['estandar','CV Estándar'],['cv avanzado','CV Avanzado'],['avanzado','CV Avanzado'],
    ['cv profesional','CV Profesional'],['actualizacion de cv profesional','CV Profesional'],['cv profesional personalizado','CV Profesional'],
    ['cv freelance','CV Freelance'],['cv freelance profesional','CV Freelance'],['curriculum freelance profesional','CV Freelance'],['portfolio personalizado','CV Freelance'],
    ['linkedin','LinkedIn Completo'],['linkedin completo','LinkedIn Completo'],['perfil profesional de linkedin','LinkedIn Completo'],
    ['2 cv profesionales','Combo 2 CV Profesionales'],['combo 2 cv','Combo 2 CV Profesionales'],['combo 2 cv profesionales','Combo 2 CV Profesionales'],
    ['cv + linkedin','Combo CV + LinkedIn'],['combo cv + linkedin','Combo CV + LinkedIn'],['combo cv linkedin','Combo CV + LinkedIn'],
    ['entrevistas','Preparación para entrevistas'],['preparacion para entrevistas','Preparación para entrevistas'],['preparacion para entrevistas laborales','Preparación para entrevistas'],
    ['kit emprendedor','Kit Emprendedor'],['kit + web','Kit Emprendedor + Web'],['kit emprendedor + web','Kit Emprendedor + Web'],['kit emprendedor web','Kit Emprendedor + Web']
  ]);
  const canonicalServiceName = value => SERVICE_ALIASES.get(serviceToken(value)) || String(value || '').trim() || 'Pendiente de definir';
  window.CVStudioNormalizeServiceName = canonicalServiceName;
  window.CVStudioServiceNameByProductId = PRODUCT_SERVICE_NAMES;

  const PERMISSION_MODULES = ['Inicio','Clientes','Administración','Marketing','Calendario','Plantillas','Archivos','Integraciones','Colaboradores','Espacios de clientes','Configuración'];
  const ROLE_PERMISSION_MAP = {
    Aprendiz: ['Inicio:ver','Clientes:ver','Clientes:editar','Plantillas:ver','Archivos:ver','Archivos:subir'],
    Operario: ['Inicio:ver','Clientes:ver','Clientes:editar','Plantillas:ver','Archivos:ver','Archivos:subir'],
    Líder: ['Inicio:ver','Clientes:ver','Clientes:editar','Calendario:ver','Calendario:editar','Plantillas:ver','Archivos:ver','Archivos:subir','Espacios de clientes:ver','Espacios de clientes:editar'],
    Supervisor: ['Inicio:ver','Clientes:ver','Clientes:editar','Administración:ver','Marketing:ver','Marketing:editar','Calendario:ver','Calendario:editar','Plantillas:ver','Plantillas:editar','Archivos:ver','Archivos:subir','Integraciones:ver','Espacios de clientes:ver','Espacios de clientes:editar'],
    Director: PERMISSION_MODULES.flatMap(module=>[`${module}:ver`,`${module}:editar`,`${module}:eliminar`])
  };
  const permissionsForRole = role => [...(ROLE_PERMISSION_MAP[role] || ROLE_PERMISSION_MAP.Aprendiz)];

  const seed = {
    version: 12,
    rules: { colab: 20, growth: 15, reserve: 5, company: 60 },
    prices: { ...SERVICE_DEFAULTS },
    clients: [], jobs: [], payments: [], executions: [], expenses: [], activities: [], calendarItems: [], urlSpaces: [], templates: [], hiddenClientRefs: [], collaborators: [{id:1,name:'pablexe',email:'pablexe@cvstudio.com.ar',role:'Director',commission:20,birthDate:'',startDate:'2026-08-01',status:'Activo',authStatus:'Activo',permissions:permissionsForRole('Director'),capabilities:['CV Profesional','LinkedIn','Cartas','Portfolio','Atención al cliente','Diseño gráfico','Marketing','Revisión'],training:{}}]
  };

  const clone = value => JSON.parse(JSON.stringify(value));
  function loadState() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORE_KEY));
      if (stored && [2,3,4,5,6,7,8,9,10,11,12].includes(stored.version)) {
        stored.version = 12;
        stored.executions = Array.isArray(stored.executions) ? stored.executions : [];
        stored.activities = Array.isArray(stored.activities) ? stored.activities : [];
        stored.calendarItems = Array.isArray(stored.calendarItems) ? stored.calendarItems : [];
        stored.urlSpaces = Array.isArray(stored.urlSpaces) ? stored.urlSpaces : [];
        stored.templates = Array.isArray(stored.templates) ? stored.templates : [];
        stored.hiddenClientRefs = Array.isArray(stored.hiddenClientRefs) ? stored.hiddenClientRefs : [];
        stored.collaborators = Array.isArray(stored.collaborators) && stored.collaborators.length ? stored.collaborators : clone(seed.collaborators);
        const roleMap={'Administrador':'Director','Coordinador':'Líder','Producción':'Operario','Diseñador':'Operario','Redactor':'Operario','Corrector':'Operario','Editor LinkedIn':'Operario','Portfolio':'Operario','Marketing':'Operario','Atención al cliente':'Operario'};
        stored.clients=(stored.clients||[]).map(c=>({...c,service:canonicalServiceName(c.service),formData:c.formData&&typeof c.formData==='object'?c.formData:{}}));
        stored.jobs=(stored.jobs||[]).map(j=>({...j,service:canonicalServiceName(j.service)}));
        stored.payments=(stored.payments||[]).map(p=>({...p,service:canonicalServiceName(p.service)}));
        stored.collaborators.forEach(c=>{c.role=roleMap[c.role]||c.role||'Aprendiz';c.roleHistory=Array.isArray(c.roleHistory)?c.roleHistory:[];c.capabilities=Array.isArray(c.capabilities)?c.capabilities:[];c.permissions=Array.isArray(c.permissions)&&c.permissions.length?c.permissions:permissionsForRole(c.role);c.training=c.training&&typeof c.training==='object'?c.training:{};});
        stored.prices={...SERVICE_DEFAULTS,...(stored.prices||{})};
        return stored;
      }
    } catch (_) {}
    localStorage.setItem(STORE_KEY, JSON.stringify(seed));
    return clone(seed);
  }
  let state = loadState();
  let clientFilter = 'Todos';
  let clientQuery = '';
  let clientDetailsOpen = false;
  let clientSelectionMode = false;
  const selectedClientIds = new Set();
  let templateFilter = 'Todas';
  let selectedTemplateId = '';
  let filesCache = [];
  let filesLoading = false;
  let filesLoaded = false;
  let filesFilter = 'todos';
  let filesQuery = '';
  const selectedFileIds = new Set();
  let showFinanceExample = false;
  let integrationHealth = null;
  let integrationAuditRunning = false;
  let integrationAuditLoadedInSession = false;
  const FORM_ALERTS_START_AT = '2026-09-12T19:00:00Z';
  const FORM_ALERTS_SEEN_KEY = 'cvstudio_ops_seen_form_requests_v1';
  let lastFormAlertCount = 0;
  function saveState(message) {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    syncLegacyClients();
    if (message) toast(message);
  }
  function resetState() {
    state = clone(seed);
    saveState('Datos de prueba restablecidos.');
    openModule(currentModule);
  }
  function syncLegacyClients() {
    clients.splice(0, clients.length, ...state.clients.map(clone));
    const current = state.clients.find(c => selectedClient && c.id === selectedClient.id) || state.clients[0];
    selectedClient = current ? (clients.find(c => c.id === current.id) || clients[0]) : null;
  }
  syncLegacyClients();

  window.addEventListener('cvstudio:create-template',event=>{
    const item=event.detail||{};
    if(!item.name||!item.url)return;
    state.templates=[...(state.templates||[]),{id:`tpl-${Date.now()}`,name:item.name,category:item.category||'CV Profesional',url:item.url,active:true,createdAt:new Date().toISOString()}];
    addActivity('settings','Plantilla creada',`${item.name} · ${item.category||'CV Profesional'}`);
    saveState();
    closeModal();
    openModule('plantillas');
    toast('Plantilla guardada y enviada a Supabase.');
  });

  const confirmedPayments = () => state.payments.filter(p => p.status === 'Confirmado');
  const totalRevenue = () => confirmedPayments().reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const totalExpenses = () => state.expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const servicePrice = service => {
    const canonical = canonicalServiceName(service);
    return Number(state.prices[canonical] ?? SERVICE_DEFAULTS[canonical] ?? 0);
  };
  const initials = name => String(name || '').trim().split(/\s+/).slice(0,2).map(x => x[0]?.toUpperCase()).join('') || 'CL';
  const nextId = list => Math.max(0, ...list.map(x => Number(x.id) || 0)) + 1;
  const formatDateTime = iso => new Intl.DateTimeFormat('es-AR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(iso));
  const argentinaDateKey = value => new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
  const todayKey = argentinaDateKey(new Date());
  const isToday = iso => { try{return argentinaDateKey(iso)===todayKey;}catch(_){return false;} };
  const esc = value => String(value ?? '').replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));

  function addActivity(type,title,detail,clientId=null) {
    state.activities.unshift({id:nextId(state.activities),type,title,detail,clientId,at:new Date().toISOString()});
    state.activities = state.activities.slice(0,50);
  }
  function typeIcon(type) {
    return ({payment:'dollar',client:'message',delivery:'check',job:'briefcase',settings:'settings'})[type] || 'clock';
  }
  function activityColor(type) {
    return ({payment:'#35d07f',client:'#9b5de5',delivery:'#3b82f6',job:'#ffb800',settings:'#28c2d8'})[type] || '#28c2d8';
  }
  function latestActivityHtml(limit=6) {
    return `<div class="activity-list">${state.activities.slice(0,limit).map(a=>`<div class="activity-item"><span class="activity-dot" style="background:${activityColor(a.type)}22;color:${activityColor(a.type)}">${icon(typeIcon(a.type))}</span><div><strong>${esc(a.title)}</strong><small>${esc(a.detail)}</small></div><time>${formatDateTime(a.at || a.createdAt)}</time></div>`).join('') || '<p class="empty-state">Todavía no hay actividad.</p>'}</div>`;
  }

  function realActivityChart(){
    const days=Array.from({length:7},(_,index)=>{
      const date=new Date();date.setUTCHours(15,0,0,0);date.setUTCDate(date.getUTCDate()-(6-index));
      return {key:argentinaDateKey(date),label:new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',day:'2-digit',month:'2-digit'}).format(date),count:0};
    });
    const byKey=new Map(days.map(day=>[day.key,day]));
    const events=[
      ...state.activities.map(item=>item.at||item.createdAt),
      ...state.payments.map(item=>item.createdAt),
      ...state.jobs.map(item=>item.createdAt)
    ].filter(Boolean);
    events.forEach(value=>{try{const day=byKey.get(argentinaDateKey(value));if(day)day.count++;}catch(_){}});
    const max=Math.max(1,...days.map(day=>day.count));
    return `<div class="real-activity-chart" aria-label="Actividad real de los últimos siete días" style="display:grid;grid-template-columns:repeat(7,1fr);gap:12px;align-items:end;min-height:210px;padding:22px 12px 4px">${days.map(day=>`<div style="display:grid;gap:8px;text-align:center;align-items:end"><b style="color:var(--text)">${day.count}</b><i style="display:block;min-height:4px;height:max(4px,calc(${day.count/max} * var(--activity-bar-height,130px)));border-radius:8px 8px 3px 3px;background:linear-gradient(180deg,#9b5de5,#3b82f6)"></i><small style="color:var(--muted)">${day.label}</small></div>`).join('')}</div>`;
  }

  function dashboardRenderer() {
    const revenue = totalRevenue();
    const salesToday = confirmedPayments().filter(p=>isToday(p.createdAt)).length;
    const activeJobs = state.jobs.filter(j=>!['Entregado','Pausado'].includes(j.stage)).length;
    const deliveredToday = state.jobs.filter(j=>j.completedAt && isToday(j.completedAt)).length;
    const consultations = state.clients.length;
    const serviceTotals = {};
    confirmedPayments().forEach(p => serviceTotals[p.service] = (serviceTotals[p.service] || 0) + Number(p.amount));
    const sortedServices = Object.entries(serviceTotals).sort((a,b)=>b[1]-a[1]);
    const interested = state.clients.filter(c=>c.status!=='Entregado').length;
    const pending = state.payments.filter(p=>p.status==='Pendiente').length;
    return `<section class="grid kpi-grid">
      ${kpi('message','Clientes registrados',consultations,'registrados en el sistema','#9b5de5')}
      ${kpi('dollar','Ventas confirmadas',confirmedPayments().length,`${salesToday} registradas hoy`,'#35d07f')}
      ${kpi('file','Trabajos activos',activeJobs,'en curso actualmente','#3b82f6')}
      ${kpi('check','Entregados hoy',deliveredToday,'finalizados en la fecha','var(--ops-accent)')}
      ${kpi('wallet','Ingresos confirmados',money(revenue),'pagos confirmados','#28c2d8')}
    </section>
    <section class="grid dashboard-layout">
      <section class="panel span-2"><div class="panel-head"><div><h2>Resumen de actividad</h2><p>Movimientos registrados en los últimos días</p></div></div>${state.activities.length || state.payments.length || state.jobs.length ? realActivityChart() : `<div class="empty-state empty-state-large"><strong>Sin actividad registrada</strong><span>Los movimientos aparecerán aquí cuando ingresen clientes, pagos o trabajos.</span></div>`}</section>
      ${panel('Actividad reciente', latestActivityHtml(4))}
      ${panel('Ingresos por servicio',`<div class="donut-wrap">${donutChart(money(revenue).replace('$ ','$'),'Confirmado')}<div class="legend">${sortedServices.map(([name,val],i)=>`<span style="--c:${['#35d07f','#3b82f6','#9b5de5','#ff8a1f'][i%4]}"><i></i>${esc(name)} · ${money(val)}</span>`).join('') || '<span>Sin pagos confirmados</span>'}</div></div>`)}
      ${panel('Embudo de ventas',`<div class="funnel"><div class="funnel-row" style="--c:#9b5de5"><span>Clientes</span><b>${consultations}</b></div><div class="funnel-row" style="--c:#3b82f6"><span>En seguimiento</span><b>${interested}</b></div><div class="funnel-row" style="--c:#ffb800"><span>Pagos pendientes</span><b>${pending}</b></div><div class="funnel-row" style="--c:#35d07f"><span>Ventas confirmadas</span><b>${confirmedPayments().length}</b></div></div>`)}
      ${panel('Estado operativo',`<div class="campaign-card"><div class="campaign-head"><span class="platform">${icon('database')} Base de datos</span><span class="status" style="--c:#35d07f">Operativa</span></div><p>Clientes, pagos, trabajos y movimientos se sincronizan con Supabase.</p></div><div class="campaign-card"><div class="campaign-head"><span class="platform">${icon('shield')} Panel anterior</span><span class="status" style="--c:#3b82f6">Disponible</span></div><p>El panel /admin permanece disponible durante la transición. No constituye una copia de seguridad.</p></div>`)}
    </section>`;
  }

  function clientPayment(c){return state.payments.find(p=>String(p.clientId)===String(c.id)&&p.status==='Confirmado')||state.payments.find(p=>String(p.clientId)===String(c.id))}

  function clientJob(c){return state.jobs.find(j=>String(j.clientId)===String(c.id)&&j.stage!=='Entregado')||state.jobs.find(j=>String(j.clientId)===String(c.id))}

  function readableDay(v){const d=new Date(v);return v&&Number.isFinite(d.getTime())?new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',day:'2-digit',month:'2-digit',year:'numeric'}).format(d):'—'}

  function visibleClients(){return state.clients.filter(c=>{const p=clientPayment(c),j=clientJob(c);const filters={'Todos':true,'Pago confirmado':p?.status==='Confirmado','Pago pendiente':p?.status!=='Confirmado'&&c.status!=='Archivado','Con trabajo':!!j,'Archivado':c.status==='Archivado'};const match=Object.hasOwn(filters,clientFilter)?filters[clientFilter]:c.status===clientFilter;return match&&(!clientQuery||[c.name,c.service,c.status,c.phone,c.email,c.city,c.code].join(' ').toLowerCase().includes(clientQuery))})}

  function clientRowsOperational(list=visibleClients()){
 if(!list.length)return '<div class="client-reg-empty">No hay clientes con esos filtros. Probá otra búsqueda.</div>';
 const tr=list.map(c=>{const p=clientPayment(c),j=clientJob(c),st=p?.status==='Confirmado'?'Confirmado':p?.status==='Pendiente'?'Pendiente':'Sin pago confirmado';
 return `<tr data-client-id="${esc(c.id)}" class="${selectedClient?.id===c.id&&clientDetailsOpen?'is-selected':''}">
 <td data-label="Cliente"><strong>${esc(c.name||'Sin nombre')}</strong><small>${esc(c.email||c.city||'')}</small></td><td data-label="Servicio">${esc(c.service||'Sin definir')}</td>
 <td data-label="Estado"><span class="status" style="--c:${statusColor(c.status)}">${esc(c.status||'Sin estado')}</span></td>
 <td data-label="Pago"><span class="client-reg-payment ${p?.status==='Confirmado'?'is-paid':'is-pending'}">${esc(st)}</span></td>
 <td data-label="Trabajo">${esc(j?.stage||'Sin asignar')}</td>
 <td data-label="Fecha">${esc(readableDay(c.createdAt||c.fecha_creacion))}</td>
 <td class="client-reg-action"><button type="button" class="button secondary small">Ver ficha</button></td></tr>`}).join('');
 return `<table class="client-reg-table"><thead><tr><th>Cliente</th><th>Servicio</th><th>Estado</th><th>Pago</th><th>Trabajo</th><th>Fecha</th><th>Detalle</th></tr></thead><tbody>${tr}</tbody></table>`;
}

  function formDataEntries(client){
    const data=client?.formData&&typeof client.formData==='object'?client.formData:{};
    return Object.entries(data).map(([key,item])=>{
      if(item&&typeof item==='object'&&!Array.isArray(item)) return {key,label:item.label||key,value:item.value||''};
      return {key,label:key,value:item||''};
    }).filter(item=>String(item.value||'').trim());
  }
  function clientInboundFilesHtml(client){
    const attached=(client?.files||[]).filter(file=>file&&(file.url||file.object_path));
    if(!attached.length)return '';
    return `<div class="client-inbound-files"><div class="panel-head"><div><h3>Archivos adjuntos</h3><p>Documentos enviados por el cliente desde el formulario.</p></div><span class="status" style="--c:#35d07f">${attached.length}</span></div><div class="client-form-summary">${attached.map((file,index)=>`<div class="fund-row"><span>${icon('file')} ${esc(file.nombre||file.name||'Archivo adjunto')}</span><div class="file-row-actions"><button class="button secondary small" type="button" data-client-file-preview="${esc(file.id||index)}">${icon('eye')} Ver</button><button class="button primary small" type="button" data-client-file-download="${esc(file.id||index)}">Descargar</button></div></div>`).join('')}</div></div>`;
  }
  function clientFormSummaryHtml(client){
    const entries=formDataEntries(client);
    const files=clientInboundFilesHtml(client);
    if(!entries.length&&!files) return `<div class="empty-state"><strong>Formulario todavía no recibido</strong><span>Cuando el cliente lo complete, sus datos aparecerán aquí y se habilitará la ficha para ChatGPT.</span></div>`;
    return `${entries.length?`<div class="client-form-summary">${entries.map(item=>`<div class="fund-row"><span>${esc(item.label)}</span><b>${esc(item.value)}</b></div>`).join('')}</div>`:''}${files}`;
  }
  function clientInboundFileRecord(client,fileId){
    const attached=(client?.files||[]).filter(file=>file&&(file.url||file.object_path));
    const file=attached.find((item,index)=>String(item.id||index)===String(fileId));
    if(!file)throw new Error('No se encontró el archivo adjunto.');
    return {
      id:file.id||fileId,
      bucket_id:file.bucket_id||'siac-archivos',
      object_path:file.url||file.object_path,
      nombre:file.nombre||file.name||'archivo-cliente',
      mime_type:file.tipo||file.type||'application/octet-stream',
      read_only:true
    };
  }
  async function openClientInboundFile(client,fileId){
    await openFileRecord(clientInboundFileRecord(client,fileId));
  }
  async function downloadClientInboundFile(client,fileId){
    await downloadFileRecord(clientInboundFileRecord(client,fileId));
  }
  function buildClientCopySheet(client){
    const entries=formDataEntries(client);
    const byKey=Object.fromEntries(entries.map(x=>[x.key,x.value]));
    const section=(title,keys)=>{const rows=keys.map(([key,label])=>[label,byKey[key]]).filter(([,v])=>String(v||'').trim());return rows.length?`\n${title}\n${rows.map(([l,v])=>`${l}: ${v}`).join('\n')}`:'';};
    return `FICHA DE CLIENTE CVSTUDIO\n\nSERVICIO CONTRATADO\n${client.service || 'Pendiente de definir'} — ${money(servicePrice(client.service))}\n\nDATOS PERSONALES\nNombre y apellido: ${client.name||''}\nNúmero de contacto: ${client.phone||''}\nCorreo: ${client.email||''}\nLocalidad: ${client.city||''}`+
      section('OBJETIVO LABORAL', [['puesto_objetivo','Puesto al que quiere postularse'],['linkedin','LinkedIn']])+
      section('EXPERIENCIA LABORAL', [['experiencia','Experiencias, puestos, períodos y tareas']])+
      section('FORMACIÓN Y ACREDITACIONES', [['educacion','Educación'],['cursos','Cursos'],['licencias','Licencias']])+
      section('INFORMACIÓN ADICIONAL', [['movilidad','Movilidad propia'],['observaciones','Observaciones']])+`

INSTRUCCIÓN PARA CHATGPT
Analizá integralmente el perfil del cliente. Redactá un CV profesional claro, convincente y compatible con ATS para el puesto objetivo. Priorizá las experiencias más relevantes, mejorá la redacción sin inventar información y entregá: Sobre mí, experiencias laborales optimizadas, formación, cursos, licencias, habilidades técnicas, competencias profesionales, palabras clave ATS y cierre.`;
  }
  function clientWorkspaceOperational(){
 if(!clientDetailsOpen)return '';
 const c=state.clients.find(x=>String(x.id)===String(selectedClient?.id));if(!c)return '';
 const p=clientPayment(c),j=clientJob(c),canEdit=!window.CVStudioAccess?.ready||window.CVStudioAccess.canAction('edit-client');
 const allowed=a=>!window.CVStudioAccess?.ready||window.CVStudioAccess.canAction(a);
 const actionButtons=[['ai-cv','file','Asistente CV'],['send-form','file','Formulario / enlace'],['signature-request','file','Firma'],['register-payment','dollar','Registrar pago'],['copy-client-sheet','file','Copiar ficha']]
 .filter(([a])=>allowed(a)).map(([a,i,label])=>`<button class="client-reg-action-button" type="button" data-action="${a}">${icon(i)} ${label}</button>`).join('');
 const field=(name,v)=>`<div class="client-reg-field"><span>${name}</span><strong>${esc(v||'—')}</strong></div>`;
 const ref=p?.transferNumber||p?.operationNumber||p?.bankReference||p?.receiptNumber||'';
 return `<section class="client-reg-detail" aria-label="Ficha administrativa">
 <header class="client-reg-detail-head"><div><small>FICHA DE CLIENTE</small><h2>${esc(c.name||'Sin nombre')}</h2><p>${esc(c.service||'Servicio sin definir')} · ${esc(c.status||'Sin estado')}</p></div>
 <div class="client-reg-head-buttons">${canEdit?'<button class="button secondary" data-action="edit-client">Editar datos</button>':''}<button type="button" class="button secondary" data-client-close>Volver al listado</button></div></header>
 <div class="client-reg-quick"><div><small>Servicio</small><strong>${esc(c.service||'No definido')}</strong></div><div><small>Pago</small><strong>${esc(p?.status||'Sin registrar')}</strong></div><div><small>Trabajo</small><strong>${esc(j?.stage||'Sin asignar')}</strong></div><div><small>Responsable</small><strong>${esc(j?.responsible||c.responsible||'Sin asignar')}</strong></div></div>
 <div class="client-reg-action-buttons">${actionButtons}</div>
 <div class="client-reg-detail-grid">
 <section class="client-reg-section"><h3>Datos de contacto</h3><p>WhatsApp se utiliza fuera del Centro de Operaciones.</p><div class="client-reg-fields">${field('Teléfono',c.phone)}${field('Correo',c.email)}${field('Localidad',c.city)}${field('Fecha de alta',readableDay(c.createdAt))}</div></section>
 <section class="client-reg-section"><h3>Pago y trabajo</h3><p>Información registrada; no representa una conversación ni un cobro simulado.</p><div class="client-reg-fields">${field('Importe',p?money(Number(p.amount||0)):'Sin registrar')}${field('Pago',p?.status||'Sin registrar')}${field('N.º de operación',ref)}${field('Trabajo',j?.stage||'Sin asignar')}${field('Entrega prevista',j?.due||'Sin fecha')}${field('Responsable',j?.responsible||c.responsible||'Sin asignar')}</div></section>
 <section class="client-reg-section client-reg-form"><h3>Formulario y archivos recibidos</h3><p>Datos que ingresó el cliente y documentos asociados.</p><div class="client-reg-form-body">${clientFormSummaryHtml(c)}</div></section>
 </div></section>`;
}

  function clientsRenderer(){
 if(clientDetailsOpen)return `<section class="client-register"><div id="clientWorkspace">${clientWorkspaceOperational()}</div></section>`;
 const active=state.clients.filter(c=>c.status!=='Archivado'),paid=active.filter(c=>clientPayment(c)?.status==='Confirmado').length;
 const pending=active.length-paid,open=state.jobs.filter(j=>!['Entregado','Pausado'].includes(j.stage)).length;
 const filters=[['Todos',state.clients.length],['Pago confirmado',paid],['Pago pendiente',pending],['Con trabajo',state.clients.filter(c=>!!clientJob(c)).length],['Archivado',state.clients.filter(c=>c.status==='Archivado').length]];
 return `<section class="client-register">
 <header class="client-reg-top"><div><small>GESTIÓN DE PEDIDOS</small><h2>Clientes y trabajos</h2><p>Registro administrativo de solicitudes, pagos y documentos. No es una bandeja de WhatsApp.</p></div>${window.CVStudioAccess?.owner?'<button type="button" class="button primary" data-action="new-client">+ Nuevo cliente</button>':''}</header>
 <div class="client-reg-kpis"><div><small>Clientes activos</small><strong>${active.length}</strong></div><div><small>Pago confirmado</small><strong>${paid}</strong></div><div><small>Sin pago confirmado</small><strong>${pending}</strong></div><div><small>Trabajos abiertos</small><strong>${open}</strong></div></div>
 <section class="client-reg-list"><div class="client-reg-list-head"><div><h3>Listado de clientes</h3><p>Elegí Ver ficha únicamente cuando necesites consultar un pedido.</p></div><label class="client-reg-search">${icon('search')}<input type="search" id="clientSearch" value="${esc(clientQuery)}" placeholder="Buscar cliente, correo o servicio…" aria-label="Buscar clientes"></label></div>
 <div class="client-reg-filters">${filters.map(([name,n])=>`<button type="button" class="client-reg-chip ${clientFilter===name?'is-active':''}" data-client-filter="${esc(name)}">${esc(name)} <b>${n}</b></button>`).join('')}</div>
 <div class="client-reg-table-wrap" id="clientRows">${clientRowsOperational()}</div></section>
 </section>`;
}

  const baseTemplates=[['base-elegante','Elegante Minimalista','CV Profesional'],['base-azul','Moderno Azul','CV Profesional'],['base-beige','Profesional Beige','CV Profesional'],['base-claro','Creativo Claro','CV Profesional'],['base-dark','Premium Dark','CV Profesional'],['base-linkedin','LinkedIn Ejecutivo','LinkedIn'],['base-combo','Combo CV + LinkedIn','Combo'],['base-portfolio','Portfolio Fotografía','Portfolio']];
  const allTemplates=()=>[...baseTemplates.map(([id,name,category])=>({id,name,category,base:true,active:true})),...(state.templates||[])];
  function templateCardOperational(item,isCustom=false){
    return `<article class="panel template-card ${selectedTemplateId===item.id?'is-selected':''}" data-template-id="${esc(item.id)}" tabindex="0"><span class="template-select-mark">${selectedTemplateId===item.id?'✓':''}</span><div class="template-preview"><div class="cv-sheet"><div><div class="photo"></div><div class="cv-lines">${'<i></i>'.repeat(8)}</div></div><div><h4>${esc(item.name)}</h4><div class="cv-lines">${'<i></i>'.repeat(14)}</div></div></div></div><div class="template-meta"><strong>${esc(item.name)}</strong><small>${esc(item.category)}</small><div class="template-actions"><button class="button secondary small" data-template-preview="${esc(item.id)}">Ver</button>${isCustom?`<a class="button secondary small" href="${esc(item.url)}" target="_blank" rel="noopener">Canva</a>`:'<span class="template-base-label">Diseño base</span>'}</div></div></article>`;
  }
  function templatesRenderer(){
    const all=allTemplates();
    const count=category=>all.filter(item=>item.category===category).length;
    const visible=all.filter(item=>templateFilter==='Todas'||item.category===templateFilter);
    const selected=all.find(item=>item.id===selectedTemplateId);
    const actions=selected?`<div class="template-selection-bar"><span>${icon('check')} <b>${esc(selected.name)}</b></span><button class="button secondary small" data-template-preview="${esc(selected.id)}">Vista previa</button><button class="button primary small" data-template-assign="${esc(selected.id)}">Usar referencia</button>${selected.base?'':`<button class="button danger small" data-template-delete="${esc(selected.id)}">Eliminar</button>`}</div>`:'';
    return `<section class="grid kpi-grid">${kpi('layers','Total plantillas',all.length,'plantillas activas','var(--ops-accent)')}${kpi('file','CV Profesionales',count('CV Profesional'),'diseños aprobados','#35d07f')}${kpi('link','LinkedIn',count('LinkedIn'),'plantillas','#3b82f6')}${kpi('layers','Combos',count('Combo'),'plantillas','#9b5de5')}${kpi('file','Portfolios',count('Portfolio'),'plantillas','#ff8a1f')}</section><section class="panel template-library-panel"><div class="panel-head"><div><h2>Biblioteca de plantillas</h2></div><button class="button primary" data-action="new-template">+ Nueva plantilla</button></div><div class="template-toolbar"><div class="filters-row">${[['Todas','Todas'],['CV Profesional','CV Profesionales'],['LinkedIn','LinkedIn'],['Combo','Combos'],['Portfolio','Portfolios']].map(([key,label])=>`<button class="filter-chip ${templateFilter===key?'is-active':''}" data-template-filter="${key}">${label} ${key==='Todas'?all.length:count(key)}</button>`).join('')}</div>${actions}</div><div class="grid template-grid">${visible.map(item=>templateCardOperational(item,!item.base)).join('')}</div></section>`;
  }

  const FILE_BUCKET='cvstudio-archivos';
  const FILE_TABLE='cvstudio_archivos_centro';
  const INBOUND_FILE_BUCKET='siac-archivos';
  const INBOUND_FILE_TABLE='archivos';
  const FILE_CATEGORIES={todos:'Todos',institucional:'Institucional',clientes:'Clientes',plantillas:'Plantillas',marketing:'Marketing',administracion:'Administración',otros:'Otros',papelera:'Papelera'};
  const fileSize=value=>{if(value===null||value===undefined||value==='')return '—';const n=Number(value||0);if(n<1024)return `${n} B`;if(n<1048576)return `${(n/1024).toFixed(1)} KB`;return `${(n/1048576).toFixed(1)} MB`;};
  const safeFileName=name=>String(name||'archivo').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(-120)||'archivo';
  async function loadFiles(force=false){
    if(filesLoading||(!force&&filesLoaded))return;
    filesLoading=true;
    try{
      const db=window.cvstudioSupabase;
      if(!db)throw new Error('Supabase no está disponible.');
      const [managed,inbound]=await Promise.all([
        db.from(FILE_TABLE).select('*').order('created_at',{ascending:false}).limit(500),
        db.from(INBOUND_FILE_TABLE).select('*').order('fecha',{ascending:false}).limit(500)
      ]);
      if(managed.error)throw managed.error;
      if(inbound.error)throw inbound.error;
      const inboundFiles=(inbound.data||[]).map(file=>{
        const client=state.clients.find(item=>item.realRequestId===file.solicitud_id);
        return {
          id:`inbound:${file.id}`,
          source:'formulario',
          read_only:true,
          bucket_id:INBOUND_FILE_BUCKET,
          object_path:file.url,
          nombre:file.nombre||'Archivo recibido',
          categoria:'clientes',
          cliente_id:client?String(client.id):null,
          solicitud_id:file.solicitud_id,
          mime_type:file.tipo||'application/octet-stream',
          tamano:null,
          uploaded_by_email:client?.name||'Formulario web',
          created_at:file.fecha,
          deleted_at:null
        };
      });
      const merged=[...(managed.data||[]),...inboundFiles],seen=new Set();
      filesCache=merged.filter(file=>{
        const key=`${file.bucket_id||FILE_BUCKET}:${file.object_path}`;
        if(seen.has(key))return false;
        seen.add(key);
        return true;
      }).sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));
      filesLoaded=true;
    }catch(error){filesLoaded=true;console.error('[CVStudio Archivos]',error);toast(`Archivos: ${error.message}`);}finally{
      filesLoading=false;
      if(currentModule==='archivos')openModule('archivos');
    }
  }
  function visibleFiles(){
    return filesCache.filter(file=>{
      const inTrash=Boolean(file.deleted_at);
      const categoryOk=filesFilter==='papelera'?inTrash:!inTrash&&(filesFilter==='todos'||file.categoria===filesFilter);
      return categoryOk&&(!filesQuery||`${file.nombre} ${file.categoria} ${file.uploaded_by_email||''}`.toLowerCase().includes(filesQuery));
    });
  }
  function filesRenderer(){
    const isOwner=window.CVStudioAccess?.owner===true;
    if(!filesLoading&&!filesLoaded)setTimeout(()=>loadFiles(),0);
    const active=filesCache.filter(f=>!f.deleted_at),trash=filesCache.filter(f=>f.deleted_at),shown=visibleFiles();
    const bytes=active.reduce((sum,f)=>sum+Number(f.tamano||0),0),images=active.filter(f=>/^image\//.test(f.mime_type||'')).length,docs=active.length-images;
    const rows=shown.map(file=>{
      const readOnly=Boolean(file.read_only);
      const selectCell=(readOnly||!isOwner)?'':`<input type="checkbox" data-file-check="${file.id}" ${selectedFileIds.has(file.id)?'checked':''}>`;
      const actions=!isOwner
        ?`<button class="button secondary small" data-file-open="${file.id}" title="Ver">${icon('eye')} Ver</button><button class="button secondary small" data-file-download="${file.id}" title="Descargar">Descargar</button>`
        :file.deleted_at
        ?`<button class="icon-action" data-file-restore="${file.id}" title="Restaurar">${icon('refresh')}</button>`
        :readOnly
          ?`<button class="button secondary small" data-file-open="${file.id}" title="Ver en una pestaña nueva">${icon('eye')} Ver</button><button class="button primary small" data-file-download="${file.id}" title="Descargar archivo">Descargar</button>`
          :`<button class="icon-action" data-file-open="${file.id}" title="Ver en una pestaña nueva">${icon('eye')}</button><button class="icon-action" data-file-download="${file.id}" title="Descargar archivo">↓</button><button class="icon-action" data-file-edit="${file.id}" title="Renombrar o mover">${icon('settings')}</button><button class="icon-action" data-file-trash="${file.id}" title="Mover a papelera">×</button>`;
      const uploader=file.source==='formulario'?(file.uploaded_by_email||'Formulario web'):((file.uploaded_by_email||'equipo').split('@')[0]);
      const date=file.created_at?new Intl.DateTimeFormat('es-AR',{day:'2-digit',month:'2-digit',year:'2-digit'}).format(new Date(file.created_at)):'—';
      return `<tr class="${selectedFileIds.has(file.id)?'is-selected':''}"><td>${selectCell}</td><td><b>${esc(file.nombre)}</b>${readOnly?'<small style="display:block;color:var(--muted);margin-top:3px">Recibido desde formulario</small>':''}</td><td>${esc(FILE_CATEGORIES[file.categoria]||file.categoria)}</td><td><span class="status" style="--c:#3b82f6">${esc((file.nombre.split('.').pop()||'FILE').toUpperCase())}</span></td><td>${fileSize(file.tamano)}</td><td>${esc(uploader)}</td><td>${date}</td><td><div class="file-row-actions">${actions}</div></td></tr>`;
    }).join('');
    return `<section class="files-toolbar panel"><div class="files-kpis"><span><small>Archivos</small><b>${active.length}</b></span><span><small>Imágenes</small><b>${images}</b></span><span><small>Documentos</small><b>${docs}</b></span><span><small>Almacenado</small><b>${fileSize(bytes)}</b></span>${isOwner?`<span><small>Papelera</small><b>${trash.length}</b></span>`:''}</div><div class="files-actions"><button class="button secondary" data-files-refresh>${icon('refresh')} Actualizar</button><button class="button primary" data-file-upload>+ Subir archivo</button></div></section><section class="panel files-center"><div class="files-filterbar"><div class="filters-row">${Object.entries(FILE_CATEGORIES).filter(([key])=>isOwner||key!=='papelera').map(([key,label])=>`<button class="filter-chip ${filesFilter===key?'is-active':''}" data-files-filter="${key}">${label}${key==='papelera'?` ${trash.length}`:''}</button>`).join('')}</div><div class="search-box"><span>${icon('search')}</span><input id="filesSearch" value="${esc(filesQuery)}" placeholder="Buscar archivo..."></div>${isOwner&&selectedFileIds.size?`<div class="files-selection"><b>${selectedFileIds.size}</b><button class="button danger small" data-files-trash-selected>Enviar a papelera</button></div>`:''}</div><div class="files-table-wrap"><table class="data-table files-table"><thead><tr><th>${isOwner?`<input type="checkbox" data-files-check-all ${shown.length&&shown.every(f=>selectedFileIds.has(f.id))?'checked':''}>`:''}</th><th>Nombre</th><th>Carpeta</th><th>Tipo</th><th>Tamaño</th><th>Subido por</th><th>Fecha</th><th></th></tr></thead><tbody>${rows||`<tr><td colspan="8"><div class="empty-state"><strong>${filesLoading?'Cargando archivos…':'Todavía no hay archivos en esta vista'}</strong><span>Usá “Subir archivo” para guardar el primer documento real.</span></div></td></tr>`}</tbody></table></div></section>`;
  }
  function openFileUploadModal(client=null){
    if(!window.CVStudioAccess?.canAction('upload-file')){toast('Sin permiso para subir archivos.');return;}
    const owner=window.CVStudioAccess?.owner===true;
    const clientOptions=state.clients.map(c=>`<option value="${c.id}" ${client?.id===c.id?'selected':''}>${esc(c.name)}</option>`).join('');
    openModal(`<h2 id="modalTitle">Subir archivos</h2><form id="fileUploadForm" class="form-grid"><label>Carpeta<select name="category"><option value="clientes" ${client?'selected':''}>Clientes</option><option value="otros">Otros</option>${owner?'<option value="institucional">Institucional</option><option value="plantillas">Plantillas</option><option value="marketing">Marketing</option><option value="administracion">Administración</option>':''}</select></label><label>Asociar a cliente<select name="clientId"><option value="">Sin asociación</option>${clientOptions}</select></label><label class="span-2 file-drop"><input type="file" name="files" multiple required accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp,.zip,.txt"><span>${icon('upload')}</span><b>Seleccionar documentos</b><small>PDF, Office, imágenes o ZIP · máximo 50 MB por archivo</small></label><div class="file-selection-preview span-2" id="fileSelectionPreview" hidden></div><div class="upload-progress span-2" id="fileUploadProgress" hidden><i></i><span>Preparando…</span></div><div class="modal-actions span-2"><button type="button" class="button secondary" data-close-modal>Cancelar</button><button class="button primary" type="submit">Guardar en CVStudio</button></div></form>`);
    const form=document.getElementById('fileUploadForm');
    const picker=form.elements.files,selection=document.getElementById('fileSelectionPreview');
    picker.onchange=()=>{const chosen=[...picker.files];selection.hidden=!chosen.length;selection.innerHTML=chosen.map((file,index)=>`<div><span>${icon('file')}<b>${esc(file.name)}</b><small>${fileSize(file.size)}</small></span>${/^(application\/pdf|image\/)/.test(file.type)?`<button class="button secondary small" type="button" data-local-file-preview="${index}">${icon('eye')} Previsualizar</button>`:''}</div>`).join('');selection.querySelectorAll('[data-local-file-preview]').forEach(button=>button.onclick=()=>{const file=chosen[Number(button.dataset.localFilePreview)],url=URL.createObjectURL(file);window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),60000);});};
    form.onsubmit=async event=>{event.preventDefault();const data=new FormData(form),files=[...form.elements.files.files];if(!files.length)return toast('Seleccioná al menos un archivo.');const target=state.clients.find(c=>String(c.id)===String(data.get('clientId')))||client;await uploadFiles(files,String(data.get('category')),target,form);};
  }
  async function uploadFiles(files,category='otros',client=null,form=null){
    if(window.CVStudioAccess?.owner!==true&&!['clientes','otros'].includes(category))return toast('Esta carpeta requiere permisos de Dirección.');
    const db=window.cvstudioSupabase;if(!db)return toast('Supabase no está disponible.');
    const submit=form?.querySelector('[type="submit"]'),progress=form?.querySelector('#fileUploadProgress');if(submit)submit.disabled=true;if(progress)progress.hidden=false;
    let completed=0;
    try{
      for(const file of files){
        if(file.size>52428800)throw new Error(`${file.name} supera el límite de 50 MB.`);
        const id=crypto.randomUUID(),folder=category==='clientes'&&client?`clientes/${client.id}`:category,path=`${folder}/${id}-${safeFileName(file.name)}`;
        if(progress)progress.querySelector('span').textContent=`Subiendo ${file.name} (${completed+1}/${files.length})…`;
        const upload=await db.storage.from(FILE_BUCKET).upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type||'application/octet-stream'});if(upload.error)throw upload.error;
        const row={id,bucket_id:FILE_BUCKET,object_path:path,nombre:file.name,categoria:category,cliente_id:client?String(client.id):null,solicitud_id:client?.realRequestId||null,mime_type:file.type||'application/octet-stream',tamano:file.size};
        const meta=await db.from(FILE_TABLE).insert(row).select().single();
        if(meta.error){await db.storage.from(FILE_BUCKET).remove([path]);throw meta.error;}
        filesCache.unshift(meta.data);completed++;
      }
      if(client){client.files=client.files||[];filesCache.filter(f=>f.cliente_id===String(client.id)).forEach(f=>{if(!client.files.some(x=>x.storageId===f.id))client.files.push({storageId:f.id,name:f.nombre,size:f.tamano,type:f.mime_type,addedAt:f.created_at});});addActivity('client','Archivos respaldados',`${client.name} · ${completed} archivo(s)`,client.id);saveState();}
      closeModal();toast(`${completed} archivo(s) guardados en Supabase.`);openModule(currentModule);
    }catch(error){console.error('[CVStudio upload]',error);toast(`No se completó la carga: ${error.message}`);if(submit)submit.disabled=false;}
  }
  async function openFileRecord(file){
    if(!file?.object_path)throw new Error('El archivo no tiene una ruta válida.');
    const viewer=window.open('about:blank','_blank');
    if(viewer){
      viewer.document.title='Abriendo archivo…';
      viewer.document.body.innerHTML='<p style="font-family:system-ui;padding:24px">Abriendo archivo…</p>';
    }
    try{
      const result=await window.cvstudioSupabase.storage.from(file.bucket_id||FILE_BUCKET).download(file.object_path);
      if(result.error)throw result.error;
      const type=file.mime_type||result.data?.type||'application/octet-stream';
      const blob=result.data?.type?result.data:new Blob([result.data],{type});
      const url=URL.createObjectURL(blob);
      if(viewer&&!viewer.closed)viewer.location.replace(url);
      else{
        const anchor=document.createElement('a');
        anchor.href=url;anchor.target='_blank';anchor.rel='noopener';
        document.body.appendChild(anchor);anchor.click();anchor.remove();
      }
      setTimeout(()=>URL.revokeObjectURL(url),300000);
    }catch(error){
      if(viewer&&!viewer.closed)viewer.close();
      throw error;
    }
  }
  async function downloadFileRecord(file){
    if(!file?.object_path)throw new Error('El archivo no tiene una ruta válida.');
    const result=await window.cvstudioSupabase.storage.from(file.bucket_id||FILE_BUCKET).download(file.object_path);
    if(result.error)throw result.error;
    const url=URL.createObjectURL(result.data),anchor=document.createElement('a');
    anchor.href=url;anchor.download=file.nombre||'archivo';anchor.target='_blank';anchor.rel='noopener';
    document.body.appendChild(anchor);anchor.click();anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function trashFileRecord(file){
    const nextPath=`papelera/${file.id}/${safeFileName(file.nombre)}`;const storage=window.cvstudioSupabase.storage.from(FILE_BUCKET);const moved=await storage.move(file.object_path,nextPath);if(moved.error)throw moved.error;const updated=await window.cvstudioSupabase.from(FILE_TABLE).update({object_path:nextPath,categoria:'papelera',deleted_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',file.id).select().single();if(updated.error)throw updated.error;filesCache=filesCache.map(f=>f.id===file.id?updated.data:f);
  }
  async function restoreFileRecord(file){
    const category='otros',nextPath=`otros/${file.id}-${safeFileName(file.nombre)}`;const storage=window.cvstudioSupabase.storage.from(FILE_BUCKET);const moved=await storage.move(file.object_path,nextPath);if(moved.error)throw moved.error;const updated=await window.cvstudioSupabase.from(FILE_TABLE).update({object_path:nextPath,categoria:category,deleted_at:null,updated_at:new Date().toISOString()}).eq('id',file.id).select().single();if(updated.error)throw updated.error;filesCache=filesCache.map(f=>f.id===file.id?updated.data:f);
  }

  function integrationDefinitions(){
    const real=state._integrationStatus||{};
    return [
      {id:'supabase',name:'Supabase',type:'Base de datos y autenticación',detail:real.supabaseDetail||'Proyecto cvstudio-core',status:integrationHealth?.supabase||real.supabase||'checking',brand:'supabase'},
      {id:'storage',name:'Supabase Storage',type:'Archivos privados',detail:real.storageDetail||'Bucket cvstudio-archivos',status:integrationHealth?.storage||real.storage||'checking',brand:'supabase'},
      {id:'mercadopago',name:'Mercado Pago',type:'Pagos y servicios',detail:real.paymentsDetail||'Verificación disponible',status:real.payments||'checking',brand:'mercadopago'},
      {id:'whatsapp',name:'WhatsApp Cloud API',type:'Número integrado al Worker',detail:'Envío mediante Worker',status:real.whatsapp||'configured',brand:'whatsapp'},
      {id:'resend',name:'Resend',type:'Correo transaccional',detail:'Historial de comunicaciones',status:real.resend||'configured',brand:'resend'},
      {id:'portfolio',name:'Cloudflare Worker',type:'Ejecución y despliegue',detail:real.portfoliosDetail||'Verificación disponible',status:real.portfolios||'checking',brand:'cloudflare'},
      {id:'facebook',name:'Meta Ads',type:'Cuenta publicitaria',detail:real.facebookDetail||'Meta Marketing API pendiente',status:real.facebook||'pending',brand:'facebook',setup:'https://business.facebook.com/settings/'},
      {id:'instagram',name:'Instagram',type:'Cuenta profesional',detail:'Meta Business pendiente',status:real.instagram||'pending',brand:'instagram',setup:'https://business.facebook.com/settings/'},
      {id:'canva',name:'Canva',type:'Diseño y plantillas',detail:real.canvaDetail||'OAuth pendiente de vinculación',status:real.canva||'pending',brand:'canva'},
      {id:'mercadolibre',name:'Mercado Libre',type:'Marketplace',detail:'OAuth pendiente',status:real.mercadolibre||'pending',brand:'mercadolibre',setup:'https://developers.mercadolibre.com.ar/'},
      {id:'analytics',name:'Google Analytics 4',type:'Analítica web',detail:'Configuración del sitio',status:real.analytics||'configured',brand:'googleanalytics'},
      {id:'chatgpt',name:'OpenAI API',type:'Servicios de IA',detail:'API de OpenAI pendiente',status:real.chatgpt||'pending',brand:'openai',setup:'https://platform.openai.com/api-keys'},
      {id:'linkedin',name:'LinkedIn',type:'Perfiles profesionales',detail:'OAuth pendiente',status:real.linkedin||'pending',brand:'linkedin',setup:'https://www.linkedin.com/developers/apps'},
      {id:'github',name:'GitHub',type:'Repositorio y despliegues',detail:'Repositorio cvstudio-ar/cvstudio-ar.github.io',status:'checking',brand:'github'},
      {id:'tiendanube',name:'Tiendanube',type:'Tienda y comercio',detail:'Credenciales de tienda por verificar',status:'checking',brand:'tiendanube'}
    ];
  }
  const integrationMeta=status=>({connected:['Verificado','#35d07f'],configured:['Configurado','#3b82f6'],pending:['Pendiente','#ffd23f'],error:['Error','#ff5d73'],checking:['Sin verificar','#28c2d8'],reported:['Acceso parcial','#e5b54b']})[status]||['Sin verificar','#8da2bd'];
  const integrationManagementUrls={
    supabase:'https://supabase.com/dashboard/projects',storage:'https://supabase.com/dashboard/projects',
    mercadopago:'https://www.mercadopago.com.ar/developers/panel',
    whatsapp:'https://business.facebook.com/settings/whatsapp-business-accounts',
    resend:'https://resend.com/overview',portfolio:'https://dash.cloudflare.com/',
    facebook:'https://business.facebook.com/settings/',instagram:'https://business.facebook.com/settings/',
    canva:'https://www.canva.com/settings/your-account',
    mercadolibre:'https://developers.mercadolibre.com.ar/',analytics:'https://analytics.google.com/',
    chatgpt:'https://platform.openai.com/',linkedin:'https://www.linkedin.com/developers/apps',
    github:'https://github.com/cvstudio-ar/cvstudio-ar.github.io',tiendanube:'https://www.tiendanube.com/'
  };
  function integrationAuditFor(id){return (state._integrationAudit?.results||[]).find(item=>item.id===id)||null;}
  function integrationVerification(item){
    const audit=integrationAuditFor(item.id);
    if(audit)return ({verified:'connected',limited:'reported',pending:'pending',configured:'configured',error:'error'})[audit.status]||'checking';
    // Mientras no exista una auditoría general, no se inventan verificaciones.
    if(item.id==='canva'&&state._integrationStatus?.canva==='connected'){
      return state._integrationStatus?.canvaVerified===true?'connected':'checking';
    }
    return item.status==='error'?'error':'checking';
  }
  function integrationVisibleDetail(item){
    const audit=integrationAuditFor(item.id);
    if(audit)return [audit.account,audit.detail].filter(Boolean).join(' · ');
    return item.id==='canva'&&state._integrationStatus?.canvaAccount?.displayName
      ? 'Cuenta: '+state._integrationStatus.canvaAccount.displayName+' · '+(state._integrationStatus.canvaTemplateFound?'Pack 16 plantillas localizado':'Pack no verificado')
      : 'Pendiente de comprobar desde el servidor';
  }
  function integrationsRenderer(){
    const items=integrationDefinitions().map(item=>({...item,uiStatus:integrationVerification(item)}));
    const verified=items.filter(x=>x.uiStatus==='connected').length;
    const toReview=items.filter(x=>x.uiStatus!=='connected'&&x.uiStatus!=='error').length;
    const errors=items.filter(x=>x.uiStatus==='error').length;
    const last=state._integrationAudit?.checkedAt||state._integrationStatus?.lastCheckedAt||null;
    return `<section class="panel integrations-compact integration-hub">
      <div class="panel-head integration-hub-head">
        <div><h2>Centro de integraciones</h2><p>Identidad, estado real, configuración y control de cada servicio. No se consideran conectadas las cuentas sin validación.</p></div>
        <button class="button primary" data-integrations-test>${icon('refresh')} Verificar conexiones</button>
      </div>
      <div class="integration-summary"><span><b>${verified}</b> verificadas</span><span><b>${toReview}</b> sin verificar / pendientes</span><span class="${errors?'has-errors':''}"><b>${errors}</b> con error</span><small>Comprobación del servidor: ${last?esc(formatDateTime(last)):'No ejecutada'}</small></div>
      <div class="integration-help"><strong>Canva · Biblioteca CVStudio</strong><span>${esc(integrationAuditFor('canva')?.account||state._integrationStatus?.canvaAccount?.displayName||'Cuenta no identificada')} · ${state._integrationStatus?.canvaTemplateFound||integrationAuditFor('canva')?.detail?.includes('16 plantillas')?'Pack de 16 modelos localizado':'Pack por validar'}. Administrá la cuenta o comprobá su autorización.</span><button class="button secondary small" data-integration-test="canva">Administrar Canva</button></div>
      <div class="integration-grid-real">${items.map(item=>{const [label,color]=integrationMeta(item.uiStatus);
        return `<article class="integration-card-real" data-integration-id="${esc(item.id)}">
          <span class="integration-brand">${brand(item.brand)}</span>
          <div class="integration-card-info"><strong>${esc(item.name)}</strong><small>${esc(item.type)}</small><p title="${esc(integrationVisibleDetail(item))}">${esc(integrationVisibleDetail(item))}</p></div>
          <span class="status" style="--c:${color}">${label}</span>
          <button class="button secondary small" data-integration-test="${esc(item.id)}">Administrar</button>
        </article>`;
      }).join('')}</div>
    </section>`;
  }
  async function openIntegrationManager(id){
    const item=integrationDefinitions().find(x=>x.id===id);if(!item)return;
    const [label]=integrationMeta(integrationVerification(item));
    const audited=integrationAuditFor(id);
    if(id==='canva'){
      let status;
      try{status=await window.CVStudioRealBridge?.canvaStatus?.();}catch(error){
        openModal(`<h2 id="modalTitle">Canva · Diagnóstico</h2><p>No se pudo comprobar la autorización: ${esc(error.message)}</p><p>No se realizó ningún cambio en la cuenta ni en las plantillas.</p><div class="modal-actions"><button class="button secondary" data-close-modal>Cerrar</button></div>`);
        return;
      }
      const name=status?.account?.displayName||'Identidad sin confirmar';
      const userId=status?.account?.userId||'No disponible';
      const content=`<div class="integration-management">
        <div class="integration-modal-head"><span class="integration-brand">${brand('canva')}</span><div><h2 id="modalTitle">Canva · Administración</h2><small>${status?.connected?'Autorización vigente':'Sin autorización activa'}</small></div></div>
        <div class="integration-management-facts">
          <div><small>Cuenta</small><strong>${esc(name)}</strong></div>
          <div><small>Identificador de Canva</small><code>${esc(userId)}</code></div>
          <div><small>Biblioteca de 16 plantillas</small><strong>${status?.templateFound?'Localizada':'No confirmada'}</strong></div>
          <div><small>Comprobación</small><span>${esc(status?.checkedAt?formatDateTime(status.checkedAt):'Pendiente')}</span></div>
        </div>
        <p class="integration-manager-note">Cambiar cuenta inicia una nueva autorización; desvincular quita el acceso guardado por CVStudio, pero nunca borra diseños en Canva. La revocación dentro de Canva se gestiona por separado.</p>
        <div class="modal-actions"><button class="button secondary" data-close-modal>Cerrar</button><a class="button secondary" href="https://www.canva.com/settings/your-account" target="_blank" rel="noopener">Abrir Canva</a><button class="button primary" id="integrationCanvaChange">${status?.connected?'Cambiar cuenta':'Conectar Canva'}</button>${status?.connected?'<button class="button danger" id="integrationCanvaDisconnect">Desvincular</button>':''}</div>
      </div>`;
      openModal(content);
      document.getElementById('integrationCanvaChange')?.addEventListener('click',async()=>{try{await window.CVStudioRealBridge?.connectCanva?.();}catch(error){toast(error.message);}});
      document.getElementById('integrationCanvaDisconnect')?.addEventListener('click',async()=>{
        if(!confirm('¿Desvincular Canva de CVStudio? Se quitará la autorización del Centro de Operaciones. No se borrarán las 16 plantillas ni los archivos originales.'))return;
        const button=document.getElementById('integrationCanvaDisconnect');if(button)button.disabled=true;
        try{
          await window.CVStudioRealBridge.disconnectCanva();
          state._integrationStatus={...(state._integrationStatus||{}),canva:'pending',canvaVerified:false,canvaDetail:'Sin autorización',canvaAccount:null,canvaTemplateFound:false,canvaCheckedAt:new Date().toISOString()};
          state._integrationAudit=null;
          saveState();closeModal();openModule('integraciones');toast('Canva desvinculado del Centro de Operaciones.');
        }catch(error){toast(error.message);if(button)button.disabled=false;}
      });
      return;
    }
    const url=integrationManagementUrls[id];
    const managed=['supabase','storage','mercadopago','portfolio','facebook'].includes(id);
    openModal(`<div class="integration-management"><div class="integration-modal-head"><span class="integration-brand">${brand(item.brand)}</span><div><h2 id="modalTitle">${esc(item.name)}</h2><small>${esc(item.type)}</small></div></div>
      <div class="integration-management-facts">
        <div><small>Estado comprobado</small><strong>${esc(label)}</strong></div>
        <div><small>Cuenta o recurso</small><strong>${esc(audited?.account||'Sin identificación verificada')}</strong></div>
        <div><small>Último control</small><strong>${esc(audited?.checkedAt?formatDateTime(audited.checkedAt):'No verificado')}</strong></div>
        <div><small>Método</small><strong>${esc(audited?.evidence||'Aún sin diagnóstico API')}</strong></div>
      </div>
      <p class="integration-manager-note">${esc(audited?.detail||'La conexión todavía no se ha probado desde el Worker. Presioná Volver a comprobar para obtener el diagnóstico.')}</p>
      <p class="integration-manager-note">${managed?'La comprobación es de lectura. Para cambiar o revocar credenciales críticas, usá la administración oficial con revisión de impacto; este panel no realizará cortes de producción.':'El acceso a este servicio requiere autorización propia. No se compartirán contraseñas ni se marcará conectado sin validación externa.'}</p>
      <div class="modal-actions"><button class="button secondary" data-close-modal>Cerrar</button>${url?`<a class="button primary" href="${esc(url)}" target="_blank" rel="noopener">Administrar en ${esc(item.name)}</a>`:''}<button class="button secondary" id="integrationRefreshSingle">Volver a comprobar</button></div></div>`);
    document.getElementById('integrationRefreshSingle')?.addEventListener('click',()=>{closeModal();testIntegrations();});
  }
  async function testIntegrations(){
    if(integrationAuditRunning)return;
    integrationAuditRunning=true;
    const button=document.querySelector('[data-integrations-test]');if(button){button.disabled=true;button.textContent='Comprobando...';}
    try{
      const db=window.cvstudioSupabase;
      if(db){
        const [database,storage]=await Promise.all([
          db.from('cvstudio_ops_stage_meta').select('id').limit(1),
          db.storage.from(FILE_BUCKET).list('',{limit:1})
        ]);
        integrationHealth={supabase:database.error?'error':'connected',storage:storage.error?'error':'connected'};
      }
      const bridge=window.CVStudioRealBridge;
      const checks=await Promise.allSettled([
        bridge?.integrationAudit?.(),
        bridge?.canvaStatus?.(),
        bridge?.metaStatus?.()
      ]);
      const audit=checks[0].status==='fulfilled'?checks[0].value:null;
      const canva=checks[1].status==='fulfilled'?checks[1].value:null;
      const meta=checks[2].status==='fulfilled'?checks[2].value:null;
      state._integrationStatus=state._integrationStatus||{};
      if(canva){
        state._integrationStatus.canva=canva.connected?'connected':canva.configured?'pending':'configured';
        state._integrationStatus.canvaVerified=Boolean(canva.connected&&canva.verified);
        state._integrationStatus.canvaAccount=canva.account||null;
        state._integrationStatus.canvaTemplateFound=Boolean(canva.templateFound);
        state._integrationStatus.canvaCheckedAt=canva.checkedAt||null;
      }
      if(meta){state._integrationStatus.facebook=meta.connected?'connected':meta.configured?'error':'pending';}
      if(audit?.ok&&Array.isArray(audit.results))state._integrationAudit={checkedAt:audit.checkedAt,results:audit.results};
      else state._integrationAudit=null;
      state._integrationStatus.lastCheckedAt=new Date().toISOString();
      saveState();openModule('integraciones');
      toast(audit?.ok?'Conexiones auditadas: revisá cuentas y servicios pendientes.':'Canva comprobado. Para auditar todas las cuentas, publicá el Worker de Integraciones v2.17.2.');
    }catch(error){console.error('[CVStudio integrations audit]',error);openModule('integraciones');toast('No se pudo completar el diagnóstico: '+error.message);}
    finally{integrationAuditLoadedInSession=true;integrationAuditRunning=false;const control=document.querySelector('[data-integrations-test]');if(control)control.disabled=false;}
  }

  function financeChartData(payments, expenses, now = new Date(), example = false) {
    const today=argentinaDateKey(now);
    const end=new Date(`${today}T12:00:00-03:00`);
    const days=Array.from({length:7},(_,i)=>{const d=new Date(end);d.setUTCDate(d.getUTCDate()-6+i);return argentinaDateKey(d);});
    const entries=[...payments.map(p=>({...p,kind:'income'})),...expenses.map(e=>({...e,kind:'expense'}))].filter(e=>Number.isFinite(Number(e.amount)) && Number.isFinite(Date.parse(e.createdAt)));
    if(example) entries.push({kind:'income',amount:100000,createdAt:`${days[0]}T12:00:00-03:00`});
    let income=0,expense=0;
    const series=[[],[],[]];
    days.forEach(day=>{income=0;expense=0;entries.forEach(e=>{if(argentinaDateKey(e.createdAt)<=day){if(e.kind==='income')income+=Number(e.amount);else expense+=Number(e.amount);}});series[0].push(income);series[1].push(expense);series[2].push(income-expense);});
    return {days,series,income,expense,balance:income-expense};
  }
  function financeChart() {
    const data=financeChartData(confirmedPayments(),state.expenses,new Date(),showFinanceExample);
    const labels=data.days.map(day=>new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'short',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date(`${day}T12:00:00-03:00`)));
    const colors=['#35d07f','#ff5d73','#38bdf8'],names=['Ingresos','Egresos','Saldo'];
    const uid=`finance-${Date.now()}`,width=1000,height=220,pad=12;
    const min=Math.min(0,...data.series.flat()),max=Math.max(1,...data.series.flat());
    const x=i=>18+i*(width-36)/6,y=v=>pad+(max-v)/(max-min)*(height-pad*2);
    const path=arr=>arr.map((v,i)=>`${i?'L':'M'} ${x(i)} ${y(v)}`).join(' ');
    return `<div class="finance-summary"><span>Ingresos<b class="positive">${money(data.income)}</b></span><span>Egresos<b class="negative">${money(data.expense)}</b></span><span>Saldo<b>${money(data.balance)}</b></span></div>${showFinanceExample?'<p class="finance-example-note">Ejemplo: incluye un ingreso ilustrativo de $100.000. No registra un pago ni modifica los fondos.</p>':''}<div class="chart-premium finance-chart"><div class="chart-premium-legend">${names.map((name,i)=>`<span style="--c:${colors[i]}"><i></i>${name}</span>`).join('')}</div><div class="chart-premium-body"><div class="chart-y-axis">${[1,.75,.5,.25,0].map(t=>`<b>${money(min+(max-min)*t)}</b>`).join('')}</div><div class="chart-premium-plot"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Ingresos, egresos y saldo acumulados en pesos, últimos siete días${showFinanceExample?', con ingreso de ejemplo de cien mil pesos':''}"><defs><linearGradient id="${uid}" x2="0" y2="1"><stop stop-color="#35d07f" stop-opacity=".18"/><stop offset="1" stop-color="#35d07f" stop-opacity="0"/></linearGradient></defs><g class="chart-premium-grid">${[0,.25,.5,.75,1].map(t=>`<line x1="0" x2="${width}" y1="${y(min+(max-min)*t)}" y2="${y(min+(max-min)*t)}"/>`).join('')}</g>${data.series.map((arr,i)=>`<path class="chart-premium-line" d="${path(arr)}" stroke="${colors[i]}" ${i===2?'stroke-dasharray="7 5"':''}/>${arr.map((v,j)=>`<circle class="chart-premium-point" cx="${x(j)}" cy="${y(v)}" r="4" fill="${colors[i]}"><title>${names[i]} · ${labels[j]}: ${money(v)}</title></circle>`).join('')}`).join('')}</svg><div class="chart-x-axis">${labels.map(l=>`<b>${l}</b>`).join('')}</div></div></div></div>`;
  }

  function adminRenderer() {
    const revenue = totalRevenue();
    const r = state.rules;
    const allocations = {
      company: revenue*r.company/100,
      colab: revenue*r.colab/100,
      growth: revenue*r.growth/100,
      reserve: revenue*r.reserve/100
    };
    const growthAvailable = Math.max(0, allocations.growth-totalExpenses());
    const collaboratorRows = {};
    (state.executions||[]).forEach(e=>{
      const key=e.responsible;
      if(!collaboratorRows[key]) collaboratorRows[key]={jobs:0,generated:0,commission:0};
      if(e.type==='cv-production'){
        if(e.status!=='Aprobado')return;
        const payment=state.payments.find(p=>p.status==='Confirmado'&&String(p.clientId)===String(e.clientId)&&canonicalServiceName(p.service)===canonicalServiceName(e.service));
        const amount=Number(payment?.amount||0);
        collaboratorRows[key].jobs+=Math.max(1,Math.min(2,Number(e.quantity)||1));
        collaboratorRows[key].generated+=amount;
        collaboratorRows[key].commission+=amount*Math.max(0,Math.min(100,Number(e.commissionRate)||0))/100;
        return;
      }
      collaboratorRows[key].jobs++;
      collaboratorRows[key].generated+=Number(e.baseAmount||0);
      collaboratorRows[key].commission+=Number(e.commissionAmount||0);
    });
    return `<section class="grid kpi-grid">${kpi('dollar','Ingresos confirmados',money(revenue),'desde pagos registrados','#35d07f')}${kpi('wallet','Disponible empresa',money(allocations.company),`${r.company}% de ingresos`,'#3b82f6')}${kpi('briefcase','Trabajos entregados',state.jobs.filter(j=>j.stage==='Entregado').length,'ejecuciones registradas','#9b5de5')}${kpi('users','Clientes',state.clients.length,'registros actuales','#ff8a1f')}${kpi('chart','Caja publicidad',money(growthAvailable),'asignado menos gastos','var(--ops-accent)')}</section><section class="grid admin-grid">
      ${panel('Distribución automática de ingresos',`<div class="donut-wrap">${donutChart(money(revenue).replace('$ ','$'),'Total',`background:conic-gradient(#35d07f 0 ${r.company}%,#3b82f6 ${r.company}% ${r.company+r.growth}%,#9b5de5 ${r.company+r.growth}% ${r.company+r.growth+r.colab}%,var(--ops-accent) ${r.company+r.growth+r.colab}% 100%)`)}<div class="legend"><span style="--c:#35d07f"><i></i>Empresa ${r.company}% · ${money(allocations.company)}</span><span style="--c:#3b82f6"><i></i>Crecimiento ${r.growth}% · ${money(allocations.growth)}</span><span style="--c:#9b5de5"><i></i>Colaboradores ${r.colab}% · ${money(allocations.colab)}</span><span style="--c:var(--ops-accent)"><i></i>Reserva ${r.reserve}% · ${money(allocations.reserve)}</span></div></div>`)}
      ${panel('Fondos y disponibilidad',`<div class="funds"><div class="fund-row"><span>Disponible Empresa</span><b>${money(allocations.company)}</b></div><div class="fund-row"><span>Fondo de Colaboradores</span><b>${money(allocations.colab)}</b></div><div class="fund-row"><span>Fondo de Crecimiento</span><b>${money(growthAvailable)}</b></div><div class="fund-row"><span>Reserva de Seguridad</span><b>${money(allocations.reserve)}</b></div></div>`)}
      ${panel('Configuración de distribución',`<div class="slider-row" style="--c:#9b5de5"><span>Colaboradores</span><input data-fund="colab" type="range" min="0" max="40" value="${r.colab}"><b id="colabValue">${r.colab}%</b></div><div class="slider-row" style="--c:#3b82f6"><span>Fondo de Crecimiento</span><input data-fund="growth" type="range" min="0" max="40" value="${r.growth}"><b id="growthValue">${r.growth}%</b></div><div class="slider-row" style="--c:var(--ops-accent)"><span>Reserva</span><input data-fund="reserve" type="range" min="0" max="20" value="${r.reserve}"><b id="reserveValue">${r.reserve}%</b></div><div class="slider-row" style="--c:#35d07f"><span>Empresa</span><input data-fund="company" type="range" min="20" max="100" value="${r.company}"><b id="companyValue">${r.company}%</b></div><p class="rules-total">Total: <strong id="rulesTotal">100%</strong></p><button class="button primary" data-action="save-funds">Guardar cambios</button>`)}
      <section class="admin-lower-grid span-3">
        <section class="panel admin-chart-panel"><div class="panel-head"><div><h2>Ingresos y egresos</h2><p>Acumulado al cierre de cada día · últimos 7 días</p></div><button class="button secondary small" data-finance-toggle>${showFinanceExample?'Ver balance real':'Ver ejemplo $100.000'}</button><button class="button secondary small" data-action="register-expense">Registrar gasto</button></div>${financeChart()}</section>
        <section class="panel admin-operations-panel">
          <div class="admin-compact-section"><div class="panel-head"><h2>Movimientos recientes</h2><button class="button secondary small" data-action="register-payment">Registrar pago</button></div><table class="data-table"><tr><th>Tipo</th><th>Detalle</th><th>Monto</th></tr>${[...confirmedPayments().map(p=>({type:'Ingreso',detail:`${p.client} · ${p.service} · ${p.paymentMethod||'Mercado Pago'}`,amount:p.amount})),...state.expenses.map(e=>({type:'Egreso',detail:e.description,amount:-e.amount}))].slice(-3).reverse().map(m=>`<tr><td>${m.type}</td><td>${esc(m.detail)}</td><td class="${m.amount<0?'negative':'positive'}">${m.amount<0?'-':''}${money(Math.abs(m.amount))}</td></tr>`).join('')||'<tr><td colspan="3">Sin movimientos registrados</td></tr>'}</table></div>
          <div class="admin-compact-section admin-services-section"><div class="panel-head"><h2>Servicios y precios</h2><button class="button secondary small" data-action="web-commerce-tools">Webs y Tiendanube</button><button class="button primary small" data-action="edit-prices">Editar precios</button></div><div class="admin-price-grid">${Object.entries(state.prices).map(([name,value])=>`<div><span>${esc(name)}</span><b>${money(value)}</b></div>`).join('')}</div></div>
          <div class="admin-compact-section"><div class="panel-head"><h2>Colaboradores y comisiones</h2></div><div class="admin-collab-grid">${Object.entries(collaboratorRows).map(([name,row])=>`<div><span>${esc(name)} · ${row.jobs} trabajos</span><b>${money(row.commission)}</b></div>`).join('') || '<div><span>Sin ejecuciones entregadas</span><b>—</b></div>'}</div></div>
        </section>
      </section>
    </section>`;
  }


  function marketingOperationalRenderer() {
    const metaStatus=state._integrationStatus?.facebook||'pending';
    const connected=metaStatus==='connected';
    const insight=window.CVStudioMarketingInsights?.analyze?.(state.metaCampaigns||[],connected);
    const num=value=>Number(value||0).toLocaleString('es-AR');
    const decimal=value=>value==null?'Sin datos':Number(value).toLocaleString('es-AR',{maximumFractionDigits:2});
    const peso=value=>value==null?'Sin datos':money(Number(value));
    if(!insight)return '<section class="panel"><h2>Marketing</h2><p>El análisis publicitario todavía no está disponible. Revisá la configuración de la herramienta.</p></section>';
    const summary=insight.totals;
    const cards=summary
      ? `${kpi('wallet','Inversión Meta Ads',peso(summary.spend),insight.period,'#3b82f6')}${kpi('eye','Impresiones',num(summary.impressions),'Meta Ads · '+insight.period,'#9b5de5')}${kpi('mouse-pointer','Clics',num(summary.clicks),'Meta Ads · '+insight.period,'#35d07f')}${kpi('chart','Resultados reportados',num(summary.results),'Según el objetivo de Meta','var(--ops-accent)')}`
      : `${kpi('wallet','Inversión Meta Ads','—','Conexión pendiente','#3b82f6')}${kpi('eye','Impresiones','—','Conexión pendiente','#9b5de5')}${kpi('mouse-pointer','Clics','—','Conexión pendiente','#35d07f')}${kpi('chart','Resultados reportados','—','Conexión pendiente','#ffb800')}`;
    const campaignRows=insight.rows.length?insight.rows.map(item=>{
      const status=item.status.toUpperCase()==='ACTIVE'?'Activa':item.status.toUpperCase()==='PAUSED'?'Pausada':item.status;
      return `<tr><td><strong>${esc(item.name)}</strong><small class="muted" style="display:block">${esc(status)} · ${esc(item.objective||'Objetivo no indicado')}</small></td><td>${peso(item.spend)}</td><td>${num(item.impressions)}</td><td>${num(item.clicks)}</td><td>${item.ctr==null?'—':decimal(item.ctr)+'%'}</td><td>${peso(item.cpc)}</td><td>${num(item.results)}</td><td>${peso(item.cpr)}</td></tr>`;
    }).join(''):'<tr><td colspan="8" class="muted" style="padding:22px">No hay campañas disponibles para este período. No se muestran datos inventados.</td></tr>';
    const suggestions=insight.suggestions.map(item=>
      `<div class="marketing-advice"><strong>${esc(item.title)}</strong><p class="muted">${esc(item.text)}</p></div>`).join('');
    const connection=connected
      ? '<span class="status" style="--c:#35d07f">Meta Ads conectado · lectura de campañas</span>'
      : '<span class="status" style="--c:#ffb800">Meta Ads sin conexión confirmada · revisá Integraciones</span>';
    return `<div class="panel marketing-campaign-intro"><strong>Optimización de campañas · CVStudio</strong><p class="muted">Este espacio prioriza Meta Ads: gasto, alcance publicitario, clics y resultados. No necesitás registrar ventas para evaluar estos indicadores.</p>${connection}<p class="muted" style="margin-top:10px">Fuente: Meta Marketing API · Período: ${esc(insight.period)} · Última consulta: al sincronizar el Centro de Operaciones. Los resultados de Meta dependen del objetivo configurado y no equivalen necesariamente a clientes o ventas.</p></div>
    <section class="grid kpi-grid">${cards}</section>
    <div class="grid marketing-growth-layout">
      <section class="panel marketing-campaign-table-panel"><div class="panel-head"><div><h2>Comparación de campañas</h2><p>CTR = clics / impresiones · CPC = gasto / clics · costo por resultado = gasto / resultados reportados.</p></div></div><div class="marketing-table-scroll"><table class="data-table marketing-campaign-table"><thead><tr><th>Campaña</th><th>Gasto</th><th>Impresiones</th><th>Clics</th><th>CTR</th><th>CPC</th><th>Resultados</th><th>Costo/result.</th></tr></thead><tbody>${campaignRows}</tbody></table></div></section>
      <section class="panel"><h2>Oportunidades de mejora</h2><p class="muted">Sugerencias automáticas orientativas basadas únicamente en los datos disponibles. No se modifican anuncios ni presupuestos.</p>${suggestions}</section>
      <section class="panel"><h2>Lectura del rendimiento</h2><div class="marketing-reading"><div><strong>CTR general</strong><b>${summary&&summary.ctr!=null?decimal(summary.ctr)+'%':'Sin datos'}</b></div><div><strong>CPC general</strong><b>${summary?peso(summary.cpc):'Sin datos'}</b></div><div><strong>Costo por resultado</strong><b>${summary?peso(summary.cpr):'Sin datos'}</b></div></div><p class="muted">Compará campañas con objetivos semejantes. El promedio global mezcla objetivos y debe interpretarse con cautela.</p></section>
      <section class="panel"><h2>Datos pendientes de integrar</h2><p class="muted">Meta Pixel y Google Analytics permiten medir visitas y eventos web después del consentimiento. Una vez publicados y validados, podremos incorporar esa información sin confundir clics con consultas y ventas.</p><p class="muted">Las ventas y los pagos siguen disponibles en Administración, pero ya no son necesarios para analizar la eficiencia de los anuncios.</p></section>
    </div>`;
  }
  const calendarTypeMeta={
    campaign:{label:'Campaña publicitaria',color:'#3b82f6',icon:'megaphone'},
    delivery:{label:'Entrega',color:'#35d07f',icon:'check'},
    task:{label:'Tarea interna',color:'#9b5de5',icon:'briefcase'},
    publication:{label:'Publicación en redes',color:'#e1306c',icon:'upload'},
    followup:{label:'Seguimiento de cliente',color:'#28c2d8',icon:'message'},
    reminder:{label:'Recordatorio',color:'#ffb800',icon:'clock'},
    projectDeadline:{label:'Vencimiento de proyecto web',color:'#679cfa',icon:'clock'}
  };
  let projectDeadlines=[],projectDeadlinesLoaded=0,projectDeadlinesPromise;
  let calendarCursor=new Date(new Date().getFullYear(),new Date().getMonth(),1);
  const localDateKey=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const parseLocalDate=value=>{const [year,month,day]=String(value||'').split('-').map(Number);return new Date(year,month-1,day);};
  const dateLabel=value=>value?new Intl.DateTimeFormat('es-AR',{day:'2-digit',month:'short',year:'numeric'}).format(parseLocalDate(String(value).slice(0,10))).replace('.',''):'—';
  const calendarItems=()=>Array.isArray(state.calendarItems)?state.calendarItems:[];
  const itemTotal=item=>item.type==='campaign'?(Number(item.totalBudget)||Number(item.dailyBudget||0)*Math.max(1,Math.round((parseLocalDate(item.endDate)-parseLocalDate(item.startDate))/86400000)+1)):Number(item.totalBudget||0);
  function calendarMonthEvents(year,month){
    const first=localDateKey(new Date(year,month,1)),last=localDateKey(new Date(year,month+1,0));
    const manual=calendarItems().filter(item=>item.startDate<=last&&(item.endDate||item.startDate)>=first).map(item=>({...item,source:'manual'}));
    const jobs=state.jobs.filter(job=>job.due&&job.due>=first&&job.due<=last).map(job=>({id:`job-${job.id}`,title:`${job.client} · ${job.service}`,type:'delivery',startDate:job.due,endDate:job.due,status:job.stage,notes:`Responsable: ${job.responsible}`,source:'job'}));
    const webProjects=window.CVStudioAccess?.canModule('monitoreo-clientes')?projectDeadlines.filter(item=>item.startDate>=first&&item.startDate<=last):[];
    return [...manual,...jobs,...webProjects].sort((a,b)=>String(a.startDate).localeCompare(String(b.startDate)));
  }
  function fullMonthCalendar(events,year,month){
    const first=new Date(year,month,1),days=new Date(year,month+1,0).getDate(),leading=(first.getDay()+6)%7,today=localDateKey(new Date());
    const cells=[];
    for(let i=0;i<leading;i++)cells.push('<div class="calendar-day is-outside"></div>');
    for(let day=1;day<=days;day++){
      const key=localDateKey(new Date(year,month,day));
      const dayEvents=events.filter(item=>item.startDate<=key&&(item.endDate||item.startDate)>=key);
      cells.push(`<div class="calendar-day ${key===today?'is-today':''}" data-calendar-day="${key}"><b>${day}</b>${dayEvents.slice(0,3).map(item=>{const meta=calendarTypeMeta[item.type]||calendarTypeMeta.reminder;return `<button class="cal-event" type="button" style="--c:${meta.color}" ${item.source==='manual'?`data-calendar-item="${item.id}"`:''} title="${esc(item.title)}">${esc(item.title)}</button>`}).join('')}${dayEvents.length>3?`<small class="calendar-more">+${dayEvents.length-3} más</small>`:''}</div>`);
    }
    while(cells.length<42)cells.push('<div class="calendar-day is-outside"></div>');
    return `<div class="calendar calendar-functional">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(name=>`<div class="day-name">${name}</div>`).join('')}${cells.join('')}</div>`;
  }
  function calendarOperationalRenderer() {
    if(window.CVStudioAccess?.ready && !window.CVStudioAccess.owner){
      return window.CVStudioStaffCalendar?.render?.() || '<section class="panel"><h2>Mi calendario</h2><p>Cargando campañas y cumpleaños…</p></section>';
    }
    const year=calendarCursor.getFullYear(),month=calendarCursor.getMonth(),events=calendarMonthEvents(year,month),manual=events.filter(e=>e.source==='manual');
    const campaigns=manual.filter(e=>e.type==='campaign'&&e.status==='Activa'),pending=manual.filter(e=>!['Completada','Cancelada'].includes(e.status)),completed=manual.filter(e=>e.status==='Completada');
    const investment=manual.filter(e=>e.type==='campaign').reduce((sum,e)=>sum+itemTotal(e),0);
    const monthTitle=new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric'}).format(calendarCursor).replace(/^./,letter=>letter.toUpperCase());
    const today=localDateKey(new Date()),upcoming=events.filter(e=>(e.endDate||e.startDate)>=today).slice(0,8);
    return `<section class="grid kpi-grid">${kpi('calendar','Actividades del mes',manual.length,'carga manual y proyectos','#9b5de5')}${kpi('megaphone','Campañas activas',campaigns.length,'publicidad en ejecución','#35d07f')}${kpi('clock','Pendientes',pending.length,'requieren seguimiento','#ff8a1f')}${kpi('check','Completadas',completed.length,'durante el mes','#3b82f6')}${kpi('wallet','Inversión planificada',money(investment),'presupuesto de campañas','var(--ops-accent)')}</section><section class="grid calendar-layout calendar-operational-layout"><section class="panel"><div class="panel-head calendar-main-head"><div><h2>${esc(monthTitle)}</h2><p>Campañas, entregas, tareas y recordatorios de CVStudio.</p></div><div class="calendar-head-actions"><button class="button secondary small" data-calendar-nav="prev" aria-label="Mes anterior">‹</button><button class="button secondary small" data-calendar-nav="today">Hoy</button><button class="button secondary small" data-calendar-nav="next" aria-label="Mes siguiente">›</button><button class="button primary" data-action="new-calendar-item">+ Nueva actividad</button></div></div><div class="calendar-wrap">${fullMonthCalendar(events,year,month)}</div></section><aside class="grid calendar-aside"><section class="panel"><div class="panel-head"><div><h2>Próximas actividades</h2><p>${upcoming.length} programadas</p></div></div>${upcoming.length?`<div class="calendar-upcoming">${upcoming.map(item=>{const meta=calendarTypeMeta[item.type]||calendarTypeMeta.reminder;return `<button type="button" class="calendar-upcoming-item" ${item.source==='manual'?`data-calendar-item="${item.id}"`:''}><i style="--c:${meta.color}"></i><span><strong>${esc(item.title)}</strong><small>${dateLabel(item.startDate)}${item.endDate&&item.endDate!==item.startDate?` → ${dateLabel(item.endDate)}`:''} · ${esc(item.status||meta.label)}</small></span></button>`}).join('')}</div>`:`<div class="empty-state"><strong>Sin actividades próximas</strong><span>Creá una desde el botón superior.</span></div>`}</section><section class="panel"><div class="panel-head"><h2>Tipos de actividad</h2></div><div class="calendar-legend">${Object.values(calendarTypeMeta).map(meta=>`<span><i style="--c:${meta.color}"></i>${meta.label}</span>`).join('')}</div></section></aside></section>`;
  }

  function collaboratorPresence(c) {
    const last = Date.parse(c.lastSeen || 0);
    const age = Number.isFinite(last) ? Date.now() - last : Infinity;
    if (c.presenceStatus === 'online' && age < 2 * 60 * 1000) return {key:'online',label:'En línea'};
    if ((c.presenceStatus === 'away' || age < 10 * 60 * 1000) && age < 10 * 60 * 1000) return {key:'away',label:'Ausente'};
    return {key:'offline',label:'Desconectado'};
  }
  function corporateEmailFromName(name) {
    const base=String(name||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[^a-z0-9]+/g,'.').replace(/^\.+|\.+$/g,'').replace(/\.{2,}/g,'.');
    if(!base) return '';
    let candidate=`${base}@cvstudio.com.ar`, n=2;
    const used=new Set((state.collaborators||[]).map(c=>String(c.email||'').toLowerCase()));
    while(used.has(candidate)) candidate=`${base}${n++}@cvstudio.com.ar`;
    return candidate;
  }
  function collaboratorsOperationalRenderer() {
    const collaborators = Array.isArray(state.collaborators) ? state.collaborators : [];
    const roleCount = new Set(collaborators.map(c=>c.role).filter(Boolean)).size;
    const active = collaborators.filter(c=>c.status==='Activo');
    const pending = collaborators.filter(c=>c.authStatus!=='Activo').length;
    const rows=collaborators.map(c=>{
      const jobs=state.jobs.filter(j=>j.responsible===c.name), ex=(state.executions||[]).filter(e=>e.responsible===c.name);
      const presence=collaboratorPresence(c);
      return `<div class="collab-row"><span class="collab-avatar-wrap" title="${presence.label}"><span class="client-avatar" style="background:#9b5de5">${initials(c.name)}</span><i class="presence-led ${presence.key}"></i></span><div class="collab-identity"><strong>${esc(c.name)}</strong><small>${esc(c.email)}</small></div><span class="status level-${String(c.role||'Aprendiz').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}">${esc(c.role)} · Nivel ${window.CVSTUDIO_LEVELS?.[c.role]?.rank||1}</span><span class="status" style="--c:${c.status==='Activo'?'#35d07f':'#ffd23f'}">${esc(c.status)}</span><small>${jobs.length} trabajos · ${ex.length} entregas</small><button class="button secondary small" data-collaborator-id="${c.id}">Administrar</button></div>`;
    }).join('');
    return `<section class="grid kpi-grid">${kpi('users','Colaboradores activos',active.length,'usuarios habilitados','#9b5de5')}${kpi('message','Accesos pendientes',pending,'requieren activar usuario','#35d07f')}${kpi('shield','Roles definidos',roleCount,'perfiles configurados','#3b82f6')}${kpi('lock','Permisos asignados',collaborators.filter(c=>c.permissions?.length).length,'según rol','var(--ops-accent)')}${kpi('chart','Actividad este mes',(state.executions||[]).length,'ejecuciones registradas','#28c2d8')}</section><section class="grid collaborators-layout"><section class="panel span-2"><div class="panel-head"><div><h2>Gestión de colaboradores</h2><p>Usuarios, roles, comisiones, fechas y estado de acceso.</p></div><button class="button primary" data-action="new-collaborator">+ Nuevo colaborador</button></div>${rows||`<div class="empty-state empty-state-large"><strong>Sin colaboradores registrados</strong><span>Creá el primer usuario para comenzar a asignar trabajos.</span></div>`}</section>${panel('Beneficios internos',`<div class="funds"><div class="fund-row"><span>Beneficio cumpleaños</span><b>+7%</b></div><div class="fund-row"><span>Día libre</span><b>Activo</b></div><div class="fund-row"><span>Liquidación mensual</span><b>Día 3</b></div><div class="fund-row"><span>Cobros de clientes</span><b>cvstudio.ar</b></div></div>`)}</section>`;
  }
  const BUILTIN_PORTFOLIOS = [
    {slug:'beauty-nails-by-eliana',name:'Beauty Nails by Eliana',menuLabel:'By Eliana',service:'Portfolio profesional · Estética',status:'Publicado',protected:false,password:'',downloads:true,primaryColor:'#9b5de5',secondaryColor:'#ffd23f',source:'Sistema',origin:'Sistema',builtin:true,publicPath:'/beauty-nails-by-eliana/'}
  ];
  let selectedUrlSpace = 'beauty-nails-by-eliana';
  const normalizeSlug=value=>String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  function storedUrlSpace(slug){ return (state.urlSpaces||[]).find(s=>s.slug===slug); }
  function upsertUrlSpace(space){
    state.urlSpaces=Array.isArray(state.urlSpaces)?state.urlSpaces:[];
    const index=state.urlSpaces.findIndex(s=>s.slug===space.slug || (space.originalSlug && s.slug===space.originalSlug));
    if(index>=0) state.urlSpaces[index]={...state.urlSpaces[index],...space}; else state.urlSpaces.push(space);
    saveState();
  }
  function getUrlSpaces() {
    const isRemovedSpace=item=>{
      const searchable=normalizeSlug(`${item?.slug||''} ${item?.name||''} ${item?.full_name||''} ${item?.brand_name||''} ${item?.username||''}`);
      return item?.deleted===true || item?.isDeleted===true || String(item?.status||'').toLowerCase()==='eliminado' || searchable.includes('julieta-ferrari') || searchable.includes('follow-digital');
    };
    const delivered=(state.clients||[]).filter(c=>c.status==='Entregado').map(c=>({
      slug:normalizeSlug(c.name),name:c.name,service:c.service,status:'Publicado',protected:false,password:'',downloads:true,primaryColor:'#9b5de5',secondaryColor:'#ffd23f',source:'operaciones'
    })).filter(item=>!isRemovedSpace(item));
    const migrated=(state.portfolios||[]).filter(p=>!isRemovedSpace(p)).map(p=>({
      id:p.id,portfolioId:p.id,authUserId:p.auth_user_id,username:p.username,slug:p.slug,name:p.full_name||p.brand_name||p.username,menuLabel:p.brand_name||p.full_name||p.username,service:p.business_type||'Portfolio',status:({active:'Publicado',draft:'Borrador',suspended:'Pausado'}[p.status]||'Borrador'),backendStatus:p.status||'draft',protected:false,password:'',downloads:true,primaryColor:p.settings?.colors?.[0]||'#9b5de5',secondaryColor:p.settings?.colors?.[2]||'#ffd23f',settings:p.settings||{},templateKey:p.template_key||'creative',portalMode:p.settings?.portalMode||'portfolio',contactEmail:p.contact_email||'',whatsapp:p.whatsapp||'',bio:p.bio||'',source:'Centro de Operaciones',origin:'Cuenta real',real:true,updatedAt:p.updated_at
    })).filter(p=>p.slug);
    const custom=(state.urlSpaces||[]).filter(s=>!isRemovedSpace(s) && !BUILTIN_PORTFOLIOS.some(b=>b.slug===s.slug));
    const merged=[...migrated,...BUILTIN_PORTFOLIOS.map(b=>({...b,...(storedUrlSpace(b.slug)||{})})),...delivered,...custom];
    const seen=new Set();
    return merged.filter(item=>item.slug&&!seen.has(item.slug)&&(seen.add(item.slug),true)).map(item=>({...item,origin:item.origin||(item.builtin?'Sistema':'Panel'),url:`https://cvstudio.com.ar${item.publicPath||`/${item.slug}`}`}));
  }
  function urlSpaceDetails(space) {
    if(!space) return `<div class="empty-state empty-state-large"><strong>Seleccioná un espacio</strong></div>`;
    return `<div class="url-config-inline">
      <section class="url-config-form-wrap">
        <div class="url-preview-toolbar"><div><span class="status" style="--c:${space.status==='Publicado'?'#35d07f':'#ffd23f'}">${esc(space.status||'Publicado')}</span><small>Origen: ${esc(space.origin||space.source||'Panel')}</small></div><div><button class="button secondary small" data-url-copy="${esc(space.url)}">${icon('copy')} Copiar URL</button><button class="button primary small" data-url-open="${esc(space.url)}">${icon('external')} Abrir</button></div></div>
        <form id="urlSpaceForm" class="form-grid url-space-form" data-original-slug="${esc(space.slug)}">
          <label>Cliente o marca<input name="name" value="${esc(space.name)}" required></label>
          <label>Nombre en menú<input name="menuLabel" value="${esc(space.menuLabel||space.name)}" required></label>
          <label>Tipo de espacio<input name="service" value="${esc(space.service)}" required></label>
          ${space.real?`<label>Usuario del cliente<input value="@${esc(space.username)}" readonly></label>`:''}
          <label class="span-2">URL pública<div class="url-slug-field"><span>cvstudio.com.ar/</span><input name="slug" value="${esc(space.slug)}" required pattern="[a-z0-9-]+" ${space.builtin?'readonly':''}></div></label>
          <label>Estado<select name="status"><option ${space.status==='Publicado'?'selected':''}>Publicado</option><option ${space.status==='Borrador'?'selected':''}>Borrador</option><option ${space.status==='Pausado'?'selected':''}>Pausado</option><option ${space.status==='Oculto'?'selected':''}>Oculto</option><option ${space.status==='Eliminado'?'selected':''}>Eliminado</option></select></label>
          <label>Modo<select name="portalMode"><option value="portfolio" ${space.portalMode!=='catalog'?'selected':''}>Portfolio profesional</option><option value="catalog" ${space.portalMode==='catalog'?'selected':''}>Catálogo de productos</option></select></label>
          ${space.real?`<div class="span-2 url-account-actions"><button type="button" class="button secondary" data-url-credentials="${esc(space.slug)}">Copiar acceso</button><button type="button" class="button secondary" data-url-password="${esc(space.slug)}">Nueva contraseña</button></div>`:`<label>Acceso<select name="protected"><option value="false">Público</option></select></label>`}
          <label>Permitir descargas<select name="downloads"><option value="true" ${space.downloads!==false?'selected':''}>Sí</option><option value="false" ${space.downloads===false?'selected':''}>No</option></select></label>
          <label>Color principal<input type="color" name="primaryColor" value="${esc(space.primaryColor||'#9b5de5')}"></label>
          <label>Color secundario<input type="color" name="secondaryColor" value="${esc(space.secondaryColor||'#ffd23f')}"></label>
          <label class="span-2">Nota interna<textarea name="note" rows="2" placeholder="Observaciones sobre este espacio">${esc(space.note||'')}</textarea></label>
          <div class="url-form-actions span-2"><div class="url-form-actions-left"><button type="button" class="button secondary" data-url-toggle="${esc(space.slug)}" data-next-status="${space.status==='Publicado'?'Oculto':'Publicado'}">${space.status==='Publicado'?'Ocultar / desactivar':'Activar y publicar'}</button><button type="button" class="button secondary" data-url-reset>Restablecer</button><button type="button" class="button danger" data-url-delete="${esc(space.slug)}">Eliminar proyecto</button></div><button type="submit" class="button primary">Guardar configuración</button></div>
        </form>
      </section>
    </div>`;
  }
  function urlOperationalRenderer() {
    const spaces=getUrlSpaces();
    if(!spaces.some(s=>s.slug===selectedUrlSpace)) selectedUrlSpace=spaces[0]?.slug||'';
    const selected=spaces.find(s=>s.slug===selectedUrlSpace);
    const cards=spaces.map(s=>`<article class="campaign-card url-space-card ${s.slug===selectedUrlSpace?'is-selected':''}" data-url-select="${esc(s.slug)}"><div class="campaign-head"><div><strong>${esc(s.name)}</strong><small>${esc(s.service)}</small></div><span class="status" style="--c:${s.status==='Publicado'?'#35d07f':'#ffd23f'}">${esc(s.status||'Publicado')}</span></div><p class="link-text">${esc(s.url)}</p><div class="url-card-actions"><button class="button secondary small" data-url-copy="${esc(s.url)}">${icon('copy')} Copiar</button><button class="button secondary small" data-url-open="${esc(s.url)}">${icon('external')} Ver</button><button class="button primary small" data-url-config="${esc(s.slug)}">${icon('settings')} Configurar</button></div></article>`).join('');
    return `<section class="url-compact-head panel"><div class="url-mini-kpis"><span><small>Espacios</small><b>${spaces.length}</b></span><span><small>Publicados</small><b>${spaces.filter(s=>s.status==='Publicado').length}</b></span><span><small>Catálogos</small><b>${spaces.filter(s=>s.portalMode==='catalog').length}</b></span><span><small>Borradores</small><b>${spaces.filter(s=>s.status==='Borrador').length}</b></span></div><div><button class="button secondary" data-action="refresh-url-spaces">${icon('refresh')} Actualizar</button><button class="button primary" data-action="new-url">+ Crear espacio</button></div></section><section class="url-workspace-inline"><section class="panel url-directory-compact"><div class="panel-head"><h2>Espacios</h2></div><div class="url-spaces-list">${cards||`<div class="empty-state"><strong>Sin espacios generados</strong></div>`}</div></section><section class="panel url-inline-editor"><div class="panel-head"><h2>Configuración</h2></div>${urlSpaceDetails(selected)}</section></section>`;
  }
  function openNewUrlModal(){
    showForm('Crear espacio de cliente','Generá la cuenta, el panel editable y la URL pública en una sola operación.',
      input('name','Nombre completo')+input('brandName','Marca o nombre profesional')+input('username','Usuario')+input('slug','URL pública')+input('contactEmail','Correo de contacto','email','',false)+input('whatsapp','WhatsApp','text','',false)+input('service','Actividad o rubro','text','Bazar')+select('portalMode','Tipo de espacio',[{value:'catalog',label:'Catálogo de productos'},{value:'portfolio',label:'Portfolio profesional'}],'catalog')+select('status','Estado inicial',[{value:'draft',label:'Borrador'},{value:'active',label:'Publicado'}],'draft')+passwordInput('password','Contraseña inicial',`CVs-${Math.random().toString(36).slice(2,10)}!`)+input('primaryColor','Color principal','color','#2f5440')+input('secondaryColor','Color secundario','color','#d5a879'),
      'Crear cuenta y espacio',async (data,form)=>{
        const name=String(data.get('name')).trim(); const slug=normalizeSlug(data.get('slug')||name);
        if(!slug){toast('Ingresá una URL válida.');return;}
        if(getUrlSpaces().some(s=>s.slug===slug)){toast('Esa URL ya existe. Elegí otra dirección.');return;}
        const submit=form.querySelector('button[type="submit"]');submit.disabled=true;submit.textContent='Creando cuenta…';
        try{const payload={fullName:name,brandName:String(data.get('brandName')||name).trim(),username:String(data.get('username')).trim().toLowerCase(),slug,contactEmail:String(data.get('contactEmail')||'').trim(),whatsapp:String(data.get('whatsapp')||'').trim(),businessType:String(data.get('service')).trim(),templateKey:String(data.get('portalMode'))==='catalog'?'local':'creative',status:String(data.get('status')),password:String(data.get('password')),bio:'',settings:{portalMode:String(data.get('portalMode')),colors:[String(data.get('primaryColor')),'#fffdf9',String(data.get('secondaryColor'))],palette:'custom',fontStyle:'elegante',showHeader:true,showSocials:true,showWhatsapp:true}};const result=await window.CVStudioRealBridge.createPortfolioClient(payload);state.portfolios=[result.client,...(state.portfolios||[])];saveState();selectedUrlSpace=slug;closeModal();openModule('generador-url');openModal(`<h2 id="modalTitle">Espacio creado</h2><p style="color:var(--muted)">Entregale estos datos al cliente.</p><div class="credentials-card"><div><span>Usuario</span><strong>@${esc(result.client.username)}</strong></div><div><span>Contraseña</span><strong>${esc(payload.password)}</strong></div><div><span>Panel editable</span><strong>cvstudio.com.ar/clientes/</strong></div><div><span>URL pública</span><strong>cvstudio.com.ar/${esc(slug)}</strong></div></div><div class="modal-actions"><button class="button primary" data-close-modal>Finalizar</button></div>`);}catch(error){toast(error.message);submit.disabled=false;submit.textContent='Crear cuenta y espacio';}
      });
    const nameInput=document.querySelector('#opsForm [name="name"]'), slugInput=document.querySelector('#opsForm [name="slug"]');
    const userInput=document.querySelector('#opsForm [name="username"]');if(nameInput&&slugInput) nameInput.addEventListener('input',()=>{if(!slugInput.dataset.manual)slugInput.value=normalizeSlug(nameInput.value);if(userInput&&!userInput.dataset.manual)userInput.value=normalizeSlug(nameInput.value).replace(/-/g,'.');});
    userInput?.addEventListener('input',()=>userInput.dataset.manual='1');
    if(slugInput) slugInput.addEventListener('input',()=>{slugInput.dataset.manual='1';slugInput.value=normalizeSlug(slugInput.value);});
  }
  renderers.inicio = function staffHome(){
  if(window.CVStudioAccess?.owner)return dashboardRenderer();
  const user=window.CVStudioAccess?.collaborator;
  const works=(state.executions||[]).filter(r=>r.type==='cv-production'&&String(r.collaboratorId)===String(user?.id));
  const units=records=>records.reduce((n,r)=>n+Math.max(1,Math.min(2,Number(r.quantity)||1)),0);
  const active=works.filter(r=>r.status!=='Rechazado'),pending=works.filter(r=>r.status==='Pendiente de revisión'),approved=works.filter(r=>r.status==='Aprobado');
  return `<section class="staff-home"><header class="staff-calendar-hero"><span>MI ESPACIO CVSTUDIO</span><h2>Bienvenido, ${esc(String(user?.name||'colaborador').split(' ')[0])}</h2><p>Consultá tus trabajos de CV, las campañas activas del equipo y tu calendario personal.</p></header>
    <div class="staff-home-stats"><article><small>CV registrados</small><strong>${units(active)}</strong></article><article><small>Por verificar</small><strong>${units(pending)}</strong></article><article><small>CV aprobados</small><strong>${units(approved)}</strong></article></div>
    <div class="staff-home-links"><button class="button primary" data-module-jump="clientes">${icon('file')} Ver mi producción CV</button><button class="button secondary" data-module-jump="calendario">${icon('calendar')} Abrir mi calendario</button></div>
    ${window.CVStudioStaffCalendar?.preview?.()||'<p class="staff-calendar-muted">Cargando fechas importantes…</p>'}</section>`;
};
  renderers.clientes = () => window.CVStudioCVProduction?.dashboard?.() || '<section class="panel"><h2>Producción de CV</h2><p>Cargando registros…</p></section>';
  renderers['asistente-ia'] = () => window.CVStudioCVAI?.render?.() || '<section class="panel"><h2>Asistente CV no disponible</h2><p>Actualizá la página para cargar el módulo.</p></section>';
  renderers.administracion = () => window.CVStudioFinanceAdmin?.render?.() || '<section class="panel"><h2>Cargando Administración financiera…</h2></section>';
  renderers.marketing = marketingOperationalRenderer;
  renderers.calendario = calendarOperationalRenderer;
  renderers.plantillas = () => window.CVStudioCanvaLibrary?.render?.() || templatesRenderer();
  renderers.archivos = filesRenderer;
  renderers.integraciones = integrationsRenderer;
  renderers.colaboradores = collaboratorsOperationalRenderer;
  renderers['generador-url'] = urlOperationalRenderer;

  const originalBind = bindModuleActions;
  bindModuleActions = function(id) {
    originalBind(id);
    if(id==='calendario'&&window.CVStudioAccess?.canModule('monitoreo-clientes')&&window.CVStudioClientProjects&&!projectDeadlinesPromise&&Date.now()-projectDeadlinesLoaded>30000){
      projectDeadlinesPromise=window.CVStudioClientProjects.calendarEntries().then(entries=>{
        projectDeadlines=entries;
        projectDeadlinesLoaded=Date.now();
        if(currentModule==='calendario')openModule('calendario');
      }).catch(()=>{}).finally(()=>{projectDeadlinesPromise=null;});
    }
    if(id==='asistente-ia')window.CVStudioCVAI?.bind?.(document.getElementById('appMain'));
    if(id==='colaboradores'){
      const btn=document.querySelector('[data-action="new-collaborator"]');
      if(btn) btn.onclick=modalCreateCollaboratorOperational;
      document.querySelectorAll('[data-collaborator-id]').forEach(button=>button.onclick=()=>{
        const c=state.collaborators.find(x=>x.id===Number(button.dataset.collaboratorId));
        if(!c)return;
        openCollaboratorManager(c);
      });
    }
    if (id === 'clientes') {
      const rerenderClients=()=>openModule('clientes');
      document.querySelectorAll('[data-client-id]').forEach(row => row.onclick = event => {
        if(event.target.closest('.client-check'))return;
        const found = state.clients.find(c=>c.id===Number(row.dataset.clientId));
        if(clientSelectionMode&&found){selectedClientIds.has(found.id)?selectedClientIds.delete(found.id):selectedClientIds.add(found.id);return rerenderClients();}
        if(found){selectedClient=clients.find(c=>c.id===found.id)||found;clientDetailsOpen=true;rerenderClients();document.getElementById('clientWorkspace')?.scrollIntoView({behavior:'smooth',block:'start'});}
      });
      document.querySelectorAll('[data-client-check]').forEach(input=>input.onchange=()=>{const id=Number(input.dataset.clientCheck);input.checked?selectedClientIds.add(id):selectedClientIds.delete(id);rerenderClients();});
      document.querySelector('[data-client-selection-toggle]')?.addEventListener('click',()=>{clientSelectionMode=!clientSelectionMode;if(!clientSelectionMode)selectedClientIds.clear();rerenderClients();});
      document.querySelector('[data-client-selection-close]')?.addEventListener('click',()=>{clientSelectionMode=false;selectedClientIds.clear();rerenderClients();});
      document.querySelector('[data-client-select-all]')?.addEventListener('change',event=>{visibleClients().forEach(c=>event.target.checked?selectedClientIds.add(c.id):selectedClientIds.delete(c.id));rerenderClients();});
      document.querySelectorAll('[data-client-bulk]').forEach(button=>button.onclick=()=>{
        const ids=new Set(selectedClientIds),chosen=state.clients.filter(c=>ids.has(c.id));if(!chosen.length)return;
        if(button.dataset.clientBulk==='archive'){
          if(!confirm(`¿Archivar ${chosen.length} clientes seleccionados?`))return;
          chosen.forEach(c=>{c.status='Archivado';c.time='Ahora';});addActivity('client','Clientes archivados',`${chosen.length} clientes`);saveState();selectedClientIds.clear();clientSelectionMode=false;rerenderClients();toast('Clientes archivados.');return;
        }
        if(!confirm(`¿Eliminar ${chosen.length} clientes? Se quitarán también sus datos operativos asociados. Esta acción no se puede deshacer.`))return;
        const refs=chosen.map(c=>c.realRequestId||c.realOrderId).filter(Boolean).map(String);state.hiddenClientRefs=[...new Set([...(state.hiddenClientRefs||[]),...refs])];
        state.clients=state.clients.filter(c=>!ids.has(c.id));state.jobs=state.jobs.filter(j=>!ids.has(j.clientId));state.payments=state.payments.filter(p=>!ids.has(p.clientId));state.executions=state.executions.filter(x=>!ids.has(x.clientId));state.activities=state.activities.filter(a=>!ids.has(a.clientId));selectedClientIds.clear();clientSelectionMode=false;selectedClient=state.clients[0]||null;saveState();rerenderClients();toast('Clientes eliminados.');
      });
      document.querySelectorAll('[data-client-filter]').forEach(btn => btn.onclick = () => {
        clientFilter=btn.dataset.clientFilter;clientDetailsOpen=false;rerenderClients();
      });
      const search=document.getElementById('clientSearch');
      if(search) search.oninput=()=>{
        clientQuery=search.value.toLowerCase().trim();document.getElementById('clientRows').innerHTML=clientRowsOperational();bindModuleActions('clientes');search.focus();search.setSelectionRange(search.value.length,search.value.length);
      };
      document.querySelectorAll('[data-client-file-preview]').forEach(button=>button.onclick=async()=>{
        const client=state.clients.find(item=>item.id===selectedClient?.id);
        try{await openClientInboundFile(client,button.dataset.clientFilePreview);toast('Archivo abierto en una pestaña nueva.');}
        catch(error){console.error('[CVStudio archivo recibido]',error);toast(`No se pudo abrir el archivo: ${error.message}`);}
      });
      document.querySelectorAll('[data-client-file-download]').forEach(button=>button.onclick=async()=>{
        const client=state.clients.find(item=>item.id===selectedClient?.id);
        try{await downloadClientInboundFile(client,button.dataset.clientFileDownload);toast('Archivo del cliente descargado.');}
        catch(error){console.error('[CVStudio archivo recibido]',error);toast(`No se pudo descargar el archivo: ${error.message}`);}
      });
      document.querySelector('[data-client-close]')?.addEventListener('click',()=>{clientDetailsOpen=false;rerenderClients();});
    }
    if(id==='plantillas' && window.CVStudioCanvaLibrary){
      window.CVStudioCanvaLibrary.bind();
      return;
    }
    if(id==='plantillas'){
      document.querySelectorAll('[data-template-filter]').forEach(btn=>btn.onclick=()=>{templateFilter=btn.dataset.templateFilter;openModule('plantillas');});
      document.querySelectorAll('[data-template-id]').forEach(card=>card.onclick=event=>{if(event.target.closest('button,a'))return;selectedTemplateId=card.dataset.templateId;openModule('plantillas');});
      document.querySelectorAll('[data-template-preview]').forEach(btn=>btn.onclick=event=>{event.stopPropagation();const item=allTemplates().find(x=>x.id===btn.dataset.templatePreview);if(!item)return;openModal(`<h2 id="modalTitle">${esc(item.name)}</h2><div class="template-modal-preview">${templateCardOperational(item,!item.base)}</div><div class="modal-actions"><button class="button secondary" data-close-modal>Cerrar</button>${item.url?`<a class="button primary" href="${esc(item.url)}" target="_blank" rel="noopener">Abrir en Canva</a>`:''}</div>`);});
      document.querySelectorAll('[data-template-assign]').forEach(btn=>btn.onclick=()=>{const item=allTemplates().find(x=>x.id===btn.dataset.templateAssign),client=state.clients.find(c=>c.id===selectedClient?.id);if(!item)return;if(client){client.templateId=item.id;client.templateName=item.name;addActivity('job','Plantilla asignada',`${client.name} · ${item.name}`,client.id);saveState();toast(`Referencia asignada a ${client.name}.`);}else toast('Seleccioná primero un cliente.');});
      document.querySelectorAll('[data-template-delete]').forEach(btn=>btn.onclick=()=>{const item=state.templates.find(x=>x.id===btn.dataset.templateDelete);if(!item||!confirm(`¿Eliminar la plantilla “${item.name}”?`))return;state.templates=state.templates.filter(x=>x.id!==item.id);selectedTemplateId='';saveState();openModule('plantillas');toast('Plantilla eliminada.');});
    }
    if(id==='archivos'){
      document.querySelector('[data-file-upload]')?.addEventListener('click',()=>openFileUploadModal());
      document.querySelector('[data-files-refresh]')?.addEventListener('click',()=>{filesCache=[];filesLoaded=false;loadFiles(true);});
      document.querySelectorAll('[data-files-filter]').forEach(btn=>btn.onclick=()=>{filesFilter=btn.dataset.filesFilter;selectedFileIds.clear();openModule('archivos');});
      const search=document.getElementById('filesSearch');if(search)search.oninput=()=>{filesQuery=search.value.toLowerCase().trim();openModule('archivos');document.getElementById('filesSearch')?.focus();};
      document.querySelectorAll('[data-file-check]').forEach(input=>input.onchange=()=>{input.checked?selectedFileIds.add(input.dataset.fileCheck):selectedFileIds.delete(input.dataset.fileCheck);openModule('archivos');});
      document.querySelector('[data-files-check-all]')?.addEventListener('change',event=>{visibleFiles().forEach(f=>event.target.checked?selectedFileIds.add(f.id):selectedFileIds.delete(f.id));openModule('archivos');});
      document.querySelectorAll('[data-file-open]').forEach(btn=>btn.onclick=async()=>{const file=filesCache.find(f=>f.id===btn.dataset.fileOpen);try{await openFileRecord(file);}catch(error){toast(error.message);}});
      document.querySelectorAll('[data-file-download]').forEach(btn=>btn.onclick=async()=>{const file=filesCache.find(f=>f.id===btn.dataset.fileDownload);try{await downloadFileRecord(file);}catch(error){toast(error.message);}});
      document.querySelectorAll('[data-file-trash]').forEach(btn=>btn.onclick=async()=>{const file=filesCache.find(f=>f.id===btn.dataset.fileTrash);if(!file||!confirm(`¿Mover “${file.nombre}” a la papelera?`))return;try{await trashFileRecord(file);openModule('archivos');toast('Archivo enviado a la papelera.');}catch(error){toast(error.message);}});
      document.querySelector('[data-files-trash-selected]')?.addEventListener('click',async()=>{const chosen=filesCache.filter(f=>selectedFileIds.has(f.id)&&!f.deleted_at&&!f.read_only);if(!chosen.length||!confirm(`¿Mover ${chosen.length} archivos a la papelera?`))return;for(const file of chosen)await trashFileRecord(file);selectedFileIds.clear();openModule('archivos');toast('Archivos enviados a la papelera.');});
      document.querySelectorAll('[data-file-restore]').forEach(btn=>btn.onclick=async()=>{const file=filesCache.find(f=>f.id===btn.dataset.fileRestore);try{await restoreFileRecord(file);openModule('archivos');toast('Archivo restaurado en Otros.');}catch(error){toast(error.message);}});
      document.querySelectorAll('[data-file-edit]').forEach(btn=>btn.onclick=()=>{const file=filesCache.find(f=>f.id===btn.dataset.fileEdit);if(!file||file.read_only)return;showForm('Renombrar o mover','Actualizá el nombre visible y la carpeta.',input('name','Nombre','text',file.nombre)+select('category','Carpeta',Object.entries(FILE_CATEGORIES).filter(([k])=>!['todos','papelera'].includes(k)).map(([value,label])=>({value,label})),file.categoria),'Guardar',async data=>{const name=String(data.get('name')||'').trim(),category=String(data.get('category'));if(!name)return toast('Ingresá un nombre.');try{const nextPath=`${category}/${file.id}-${safeFileName(name)}`;const move=await window.cvstudioSupabase.storage.from(FILE_BUCKET).move(file.object_path,nextPath);if(move.error)throw move.error;const update=await window.cvstudioSupabase.from(FILE_TABLE).update({nombre:name,categoria:category,object_path:nextPath,updated_at:new Date().toISOString()}).eq('id',file.id).select().single();if(update.error)throw update.error;filesCache=filesCache.map(f=>f.id===file.id?update.data:f);closeModal();openModule('archivos');toast('Archivo actualizado.');}catch(error){toast(error.message);}});});
    }
    if(id==='integraciones'){
      document.querySelector('[data-integrations-test]')?.addEventListener('click',testIntegrations);
      document.querySelectorAll('[data-integration-test]').forEach(btn=>btn.onclick=()=>openIntegrationManager(btn.dataset.integrationTest));
      if(!integrationAuditLoadedInSession && !integrationAuditRunning)window.setTimeout(()=>testIntegrations(),0);
    }
    if(id==='generador-url') {
      const refreshSelection=(slug)=>{selectedUrlSpace=slug;openModule('generador-url');};
      const openConfig=(slug)=>{selectedUrlSpace=slug;openModule('generador-url');};
      document.querySelectorAll('[data-url-select]').forEach(card=>card.onclick=e=>{if(e.target.closest('button'))return;refreshSelection(card.dataset.urlSelect);});
      document.querySelectorAll('[data-url-config]').forEach(btn=>btn.onclick=e=>{e.stopPropagation();openConfig(btn.dataset.urlConfig);});
      document.querySelectorAll('[data-url-copy]').forEach(btn=>btn.onclick=async e=>{e.stopPropagation();try{await navigator.clipboard.writeText(btn.dataset.urlCopy);toast('URL copiada al portapapeles.');}catch(_){toast('No se pudo copiar automáticamente.');}});
      document.querySelectorAll('[data-url-open]').forEach(btn=>btn.onclick=e=>{e.stopPropagation();window.open(btn.dataset.urlOpen,'_blank','noopener');});
      const form=document.getElementById('urlSpaceForm');
      if(form) form.onsubmit=async e=>{e.preventDefault();const data=new FormData(form),originalSlug=form.dataset.originalSlug,slug=normalizeSlug(data.get('slug'));if(!slug){toast('Ingresá una URL válida.');return;}if(getUrlSpaces().some(s=>s.slug===slug&&s.slug!==originalSlug)){toast('Esa URL ya está utilizada.');return;}const current=getUrlSpaces().find(s=>s.slug===originalSlug)||{};const updated={...current,slug:current.builtin?originalSlug:slug,name:String(data.get('name')).trim(),menuLabel:String(data.get('menuLabel')||data.get('name')).trim(),service:String(data.get('service')).trim(),status:String(data.get('status')),portalMode:String(data.get('portalMode')||current.portalMode||'portfolio'),downloads:String(data.get('downloads'))!=='false',protected:String(data.get('protected'))==='true',note:String(data.get('note')||''),primaryColor:String(data.get('primaryColor')||'#9b5de5'),secondaryColor:String(data.get('secondaryColor')||'#ffd23f')};try{if(current.real){const changes={full_name:updated.name,brand_name:updated.menuLabel,business_type:updated.service,slug:updated.slug,status:({Publicado:'active',Borrador:'draft',Pausado:'suspended',Oculto:'suspended'}[updated.status]||'draft'),settings:{...(current.settings||{}),portalMode:updated.portalMode,downloads:updated.downloads,note:updated.note,colors:[updated.primaryColor,'#fffdf9',updated.secondaryColor]}};const result=await window.CVStudioRealBridge.updatePortfolioClient(current.portfolioId,changes);state.portfolios=(state.portfolios||[]).map(p=>p.id===current.portfolioId?result.client:p);saveState();}else{upsertUrlSpace({...updated,origin:current.builtin?'Sistema':'Panel'});}selectedUrlSpace=updated.slug;closeModal();openModule('generador-url');toast('Cuenta y publicación actualizadas.');}catch(error){toast(error.message);}};
      const reset=document.querySelector('[data-url-reset]');if(reset)reset.onclick=()=>{if(confirm('¿Restablecer los cambios de este espacio?')){state.urlSpaces=state.urlSpaces.filter(s=>s.slug!==form.dataset.originalSlug);saveState();openModule('generador-url');toast('Configuración restablecida.');}};
      const toggleBtn=document.querySelector('[data-url-toggle]');if(toggleBtn)toggleBtn.onclick=async()=>{const slug=toggleBtn.dataset.urlToggle,space=getUrlSpaces().find(s=>s.slug===slug);if(!space)return;const next=toggleBtn.dataset.nextStatus||'Oculto';try{if(space.real){const result=await window.CVStudioRealBridge.updatePortfolioClient(space.portfolioId,{status:next==='Publicado'?'active':'suspended'});state.portfolios=state.portfolios.map(p=>p.id===space.portfolioId?result.client:p);saveState();}else upsertUrlSpace({...space,status:next});openModule('generador-url');toast(next==='Publicado'?'Espacio publicado.':'Espacio pausado.');}catch(error){toast(error.message);}};
      document.querySelector('[data-action="refresh-url-spaces"]')?.addEventListener('click',async()=>{toast('Actualizando espacios…');await window.CVStudioRealBridge.loadReal();state=loadState();openModule('generador-url');toast('Espacios sincronizados.');});
      document.querySelector('[data-url-credentials]')?.addEventListener('click',async e=>{const space=getUrlSpaces().find(s=>s.slug===e.currentTarget.dataset.urlCredentials);await navigator.clipboard.writeText(`Acceso CVStudio\nUsuario: ${space.username}\nPanel editable: https://cvstudio.com.ar/clientes/\nEspacio público: ${space.url}`);toast('Acceso copiado.');});
      document.querySelector('[data-url-password]')?.addEventListener('click',async e=>{const space=getUrlSpaces().find(s=>s.slug===e.currentTarget.dataset.urlPassword),password=`CVs-${Math.random().toString(36).slice(2,10)}!`;if(!confirm(`¿Generar una nueva contraseña para @${space.username}?`))return;try{await window.CVStudioRealBridge.resetPortfolioPassword(space.portfolioId,password);await navigator.clipboard.writeText(`Usuario: ${space.username}\nContraseña: ${password}\nIngreso: https://cvstudio.com.ar/clientes/`);toast('Nueva contraseña copiada.');}catch(error){toast(error.message);}});
      const deleteBtn=document.querySelector('[data-url-delete]');if(deleteBtn)deleteBtn.onclick=async()=>{const slug=deleteBtn.dataset.urlDelete,space=getUrlSpaces().find(s=>s.slug===slug);if(!space||!confirm(`¿Eliminar definitivamente la cuenta y el espacio /${slug}?`))return;try{if(space.real){await window.CVStudioRealBridge.deletePortfolioClient(space.portfolioId);state.portfolios=state.portfolios.filter(p=>p.id!==space.portfolioId);saveState();selectedUrlSpace='';}else upsertUrlSpace({...space,status:'Eliminado',deleted:true});openModule('generador-url');toast('Cuenta y espacio eliminados.');}catch(error){toast(error.message);}};
      const slugField=form?.querySelector('[name="slug"]');if(slugField)slugField.addEventListener('input',()=>slugField.value=normalizeSlug(slugField.value));
      const newBtn=document.querySelector('[data-action="new-url"]');
      if(newBtn)newBtn.onclick=openNewUrlModal;
    }
    if(id==='administracion') {
      document.querySelector('[data-finance-toggle]')?.addEventListener('click',()=>{showFinanceExample=!showFinanceExample;openModule('administracion');});
      const updateTotal=()=>{
        const values=[...document.querySelectorAll('input[data-fund]')].reduce((sum,input)=>sum+Number(input.value),0);
        const out=document.getElementById('rulesTotal');
        if(out){out.textContent=`${values}%`;out.style.color=values===100?'#35d07f':'#ff5d73';}
      };
      document.querySelectorAll('input[data-fund]').forEach(input=>input.addEventListener('input',updateTotal));
      updateTotal();
    }
    if(id==='calendario') {
      document.querySelectorAll('[data-calendar-nav]').forEach(button=>button.onclick=()=>{
        const action=button.dataset.calendarNav;
        if(action==='today')calendarCursor=new Date(new Date().getFullYear(),new Date().getMonth(),1);
        else calendarCursor=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()+(action==='next'?1:-1),1);
        openModule('calendario');
      });
      document.querySelectorAll('[data-calendar-day]').forEach(day=>day.ondblclick=()=>modalCalendarItem(null,day.dataset.calendarDay));
      document.querySelectorAll('[data-calendar-item]').forEach(button=>button.onclick=event=>{event.stopPropagation();modalCalendarItem(Number(button.dataset.calendarItem));});
    }
  };

  function showForm(title,desc,body,submitText,onSubmit) {
    openModal(`<h2 id="modalTitle">${title}</h2><p style="color:var(--muted)">${desc}</p><form id="opsForm" class="form-grid">${body}<div class="modal-actions" style="grid-column:1/-1"><button type="button" class="button secondary" data-close-modal>Cancelar</button><button type="submit" class="button primary">${submitText}</button></div></form>`);
    const form=document.getElementById('opsForm');
    form.addEventListener('submit',event=>{event.preventDefault();onSubmit(new FormData(form),form);});
  }
  const input = (name,label,type='text',value='',required=true) => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${required?'required':''}></label>`;
  const passwordInput = (name,label,value='',required=true) => `<label>${label}<div class="password-field"><input name="${name}" type="text" value="${esc(value)}" autocomplete="new-password" spellcheck="false" ${required?'required':''}><button type="button" class="password-toggle" aria-label="Ocultar contraseña" title="Mostrar u ocultar contraseña" data-password-toggle><span data-eye-open>Ocultar</span><span data-eye-closed hidden>Mostrar</span></button></div><small class="field-help">Visible durante el alta para poder verificarla antes de crear el acceso.</small></label>`;
  const select = (name,label,options,value='') => `<label>${label}<select name="${name}">${options.map(item=>{const o=typeof item==='object'?item:{value:item,label:item};return `<option value="${esc(o.value)}" ${String(o.value)===String(value)?'selected':''}>${esc(o.label)}</option>`}).join('')}</select></label>`;

  function modalCalendarItem(id=null,presetDate='') {
    const existing=id?calendarItems().find(item=>item.id===Number(id)):null;
    const today=presetDate||localDateKey(new Date()),item=existing||{title:'',type:'campaign',startDate:today,endDate:today,startTime:'09:00',status:'Planificada',platform:'Facebook / Instagram',objective:'Mensajes por WhatsApp',dailyBudget:'',totalBudget:'',reminder:'1 día antes',notes:''};
    const body=input('title','Título de la actividad','text',item.title)+
      select('type','Tipo de actividad',Object.entries(calendarTypeMeta).filter(([value])=>value!=='projectDeadline').map(([value,meta])=>({value,label:meta.label})),item.type)+
      input('startDate','Fecha de inicio','date',item.startDate)+input('endDate','Fecha de finalización','date',item.endDate||item.startDate)+
      input('startTime','Hora','time',item.startTime||'09:00',false)+select('status','Estado',['Planificada','Activa','Pausada','Completada','Cancelada'],item.status||'Planificada')+
      `<div class="calendar-campaign-fields span-2"><div class="form-grid">${select('platform','Plataforma',['Facebook / Instagram','Facebook','Instagram','Google','WhatsApp','Otra'],item.platform||'Facebook / Instagram')}${input('objective','Objetivo','text',item.objective||'',false)}${input('dailyBudget','Presupuesto diario','number',item.dailyBudget||'',false)}${input('totalBudget','Presupuesto total estimado','number',item.totalBudget||'',false)}</div><div class="calendar-budget-preview"><span>Duración: <b id="calendarDuration">1 día</b></span><span>Total calculado: <b id="calendarCalculatedTotal">$ 0</b></span></div></div>`+
      select('reminder','Recordatorio',['Sin recordatorio','El mismo día','1 día antes','2 días antes','Mitad de campaña y último día'],item.reminder||'1 día antes')+
      `<label class="span-2">Notas<textarea name="notes" rows="3" placeholder="Detalles, público, pieza utilizada u observaciones">${esc(item.notes||'')}</textarea></label>`;
    showForm(existing?'Editar actividad':'Nueva actividad',existing?'Actualizá los datos o eliminá esta actividad.':'Registrá campañas, entregas, tareas, publicaciones y recordatorios.',body,existing?'Guardar cambios':'Crear actividad',data=>{
      const startDate=String(data.get('startDate')),endDate=String(data.get('endDate')||startDate);
      if(endDate<startDate){toast('La fecha de finalización no puede ser anterior al inicio.');return;}
      const record={id:existing?.id||nextId(calendarItems()),title:String(data.get('title')).trim(),type:String(data.get('type')),startDate,endDate,startTime:String(data.get('startTime')||''),status:String(data.get('status')),platform:String(data.get('platform')||''),objective:String(data.get('objective')||''),dailyBudget:Number(data.get('dailyBudget')||0),totalBudget:Number(data.get('totalBudget')||0),reminder:String(data.get('reminder')),notes:String(data.get('notes')||''),createdAt:existing?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
      state.calendarItems=calendarItems();
      const index=state.calendarItems.findIndex(x=>x.id===record.id);
      if(index>=0)state.calendarItems[index]=record;else state.calendarItems.push(record);
      addActivity('settings',existing?'Actividad actualizada':'Actividad programada',`${record.title} · ${dateLabel(record.startDate)}`);saveState();closeModal();calendarCursor=parseLocalDate(record.startDate);calendarCursor.setDate(1);openModule('calendario');toast(existing?'Actividad actualizada.':'Actividad creada en el calendario.');
    });
    const form=document.getElementById('opsForm'),typeField=form?.querySelector('[name="type"]'),campaignFields=form?.querySelector('.calendar-campaign-fields');
    const refreshCampaign=()=>{
      if(campaignFields)campaignFields.hidden=typeField?.value!=='campaign';
      const start=form?.querySelector('[name="startDate"]')?.value,end=form?.querySelector('[name="endDate"]')?.value,daily=Number(form?.querySelector('[name="dailyBudget"]')?.value||0);
      let days=1;if(start&&end&&end>=start)days=Math.max(1,Math.round((parseLocalDate(end)-parseLocalDate(start))/86400000)+1);
      const duration=document.getElementById('calendarDuration'),total=document.getElementById('calendarCalculatedTotal');if(duration)duration.textContent=`${days} día${days===1?'':'s'}`;if(total)total.textContent=money(days*daily);
      const totalInput=form?.querySelector('[name="totalBudget"]');if(totalInput&&document.activeElement!==totalInput)totalInput.value=daily?days*daily:(existing?.totalBudget||'');
    };
    form?.querySelectorAll('[name="type"],[name="startDate"],[name="endDate"],[name="dailyBudget"]').forEach(field=>field.addEventListener('input',refreshCampaign));refreshCampaign();
    if(existing){const actions=form?.querySelector('.modal-actions');actions?.insertAdjacentHTML('afterbegin','<button type="button" class="button danger" id="deleteCalendarItem">Eliminar</button>');document.getElementById('deleteCalendarItem').onclick=()=>{if(!confirm(`¿Eliminar “${existing.title}” del calendario?`))return;state.calendarItems=calendarItems().filter(x=>x.id!==existing.id);addActivity('settings','Actividad eliminada',existing.title);saveState();closeModal();openModule('calendario');toast('Actividad eliminada.');};}
  }


  const LEVELS=['Aprendiz','Operario','Líder','Supervisor','Director'];
  const CAPABILITIES=['CV Profesional','LinkedIn','Cartas','Portfolio','Atención al cliente','Diseño gráfico','Marketing','Revisión'];
  const PERMISSION_ACTIONS=['ver','editar','asignar','subir','eliminar'];
  const permissionLabel={ver:'Ver',editar:'Editar',asignar:'Asignar',subir:'Subir',eliminar:'Eliminar'};
  function collaboratorStats(c){
    const jobs=state.jobs.filter(j=>j.responsible===c.name);
    const executions=(state.executions||[]).filter(e=>e.responsible===c.name);
    const completed=jobs.filter(j=>j.stage==='Entregado'||j.completedAt).length;
    const commission=executions.reduce((sum,e)=>sum+Number(e.commissionAmount||e.commission||0),0);
    return {jobs:jobs.length,completed,executions:executions.length,commission};
  }
  function permissionsHtml(c){
    const selected=new Set(c.permissions||permissionsForRole(c.role));
    return `<div class="permission-matrix">${PERMISSION_MODULES.map(module=>`<div class="permission-module"><strong>${esc(module)}</strong><div>${PERMISSION_ACTIONS.map(action=>{const key=`${module}:${action}`;return `<label class="permission-check"><input type="checkbox" name="permission" value="${esc(key)}" ${selected.has(key)?'checked':''}>${permissionLabel[action]}</label>`}).join('')}</div></div>`).join('')}</div>`;
  }
  function openCollaboratorManager(c){
    const canManage=window.CVStudioAccess?.level==='Director';
    const stats=collaboratorStats(c);
    const history=(c.roleHistory||[]).slice().reverse().map(h=>`<div class="history-row"><span>${esc(h.from||'Ingreso')} → <b>${esc(h.to)}</b></span><small>${esc((h.at||'').slice(0,10))} · ${esc(h.by||'Director')} · ${Number(h.commission||0)}%</small></div>`).join('')||'<p class="auth-note">Sin cambios de nivel registrados.</p>';
    const courseDescriptions={
      'CV Profesional':'Analizar un CV, mejorar su redacción y aplicar el diseño y control ATS de CVStudio.',
      'LinkedIn':'Preparar una propuesta de titular, acerca de y experiencia profesional.',
      'Cartas':'Redactar una carta personalizada que respete la información del CV.',
      'Portfolio':'Organizar una presentación profesional de proyectos y trabajos.',
      'Atención al cliente':'Resolver consultas simuladas con un tono claro, cordial y comercial.',
      'Diseño gráfico':'Revisar legibilidad, márgenes, imágenes y coherencia visual.',
      'Marketing':'Crear una propuesta de publicación y un mensaje de presentación de servicios.',
      'Revisión':'Detectar y corregir errores de contenido, estilo y ortografía.'
    };
    const progress=CAPABILITIES.filter(cap=>['Aprobado','Habilitado'].includes(c.training?.[cap])).length;
    const training=CAPABILITIES.map((cap,i)=>{
      const detail=c.trainingDetails?.[cap]||{};
      const raw=c.training?.[cap]||'Pendiente';
      const status=raw==='En progreso'?'En curso':raw==='Habilitado'?'Aprobado':raw;
      return `<article class="training-track-card"><div class="training-track-title"><strong>${i+1}. ${esc(cap)}</strong><span class="status">${esc(status)}</span></div><p>${esc(courseDescriptions[cap]||'Actividad práctica supervisada.')}</p>
        <label>Estado<select data-training-status="${esc(cap)}" ${!canManage?'disabled':''}>${['Pendiente','En curso','En revisión','Aprobado','Requiere corrección'].map(opt=>`<option value="${opt}" ${status===opt?'selected':''}>${opt}</option>`).join('')}</select></label>
        <label>Fecha de inicio<input type="date" data-training-start="${esc(cap)}" value="${esc(detail.startDate||'')}" ${!canManage?'disabled':''}></label>
        <label>Fecha de aprobación<input type="date" data-training-done="${esc(cap)}" value="${esc(detail.completedAt||'')}" ${!canManage?'disabled':''}></label>
        <label>Enlace a ejercicio o evidencia<input type="url" placeholder="https://..." data-training-evidence="${esc(cap)}" value="${esc(detail.evidence||'')}" ${!canManage?'disabled':''}></label>
        <label class="training-notes-label">Observaciones del supervisor<textarea rows="2" data-training-notes="${esc(cap)}" ${!canManage?'disabled':''}>${esc(detail.notes||'')}</textarea></label>
      </article>`;
    }).join('');
    const granted=(c.permissions||permissionsForRole(c.role));
    openModal(`<h2 id="modalTitle">${esc(c.name)}</h2><p style="color:var(--muted)">${esc(c.email)}</p><div class="career-track">${LEVELS.map(l=>`<span class="${l===c.role?'current':''} ${window.CVSTUDIO_LEVELS[l].rank<window.CVSTUDIO_LEVELS[c.role]?.rank?'done':''}">${esc(l)}</span>`).join('')}</div>
      <div class="collab-manager-tabs"><button class="is-active" data-collab-tab="resumen">Resumen</button><button data-collab-tab="permisos">Permisos</button><button data-collab-tab="formacion">Capacitación</button><button data-collab-tab="trayectoria">Trayectoria</button></div>
      <section data-collab-pane="resumen"><div class="funds"><div class="fund-row"><span>Nivel</span><b>${esc(c.role)}</b></div><div class="fund-row"><span>Comisión</span><b>${c.commission}%</b></div><div class="fund-row"><span>Ingreso</span><b>${esc(c.startDate||'—')}</b></div><div class="fund-row"><span>Cumpleaños</span><b>${esc(c.birthDate||'—')}</b></div><div class="fund-row"><span>Acceso</span><b>${esc(c.authStatus||'Pendiente')}</b></div></div><div class="collab-stat-grid"><div><span>Trabajos asignados</span><b>${stats.jobs}</b></div><div><span>Entregados</span><b>${stats.completed}</b></div><div><span>Ejecuciones</span><b>${stats.executions}</b></div><div><span>Comisiones</span><b>${money(stats.commission)}</b></div></div></section>
      <section data-collab-pane="permisos" hidden><p class="auth-note">${granted.length} permisos asignados. Se aplican al guardar la edición del colaborador.</p><div class="permission-summary">${PERMISSION_MODULES.map(module=>{const count=granted.filter(p=>p.startsWith(module+':')).length;return `<span><b>${esc(module)}</b><small>${count?count+' acciones':'Sin acceso'}</small></span>`}).join('')}</div></section>
      <section data-collab-pane="formacion" hidden><div class="training-summary"><strong>Progreso: ${progress} de ${CAPABILITIES.length} módulos aprobados</strong><div class="training-progress"><span style="width:${Math.round(progress/CAPABILITIES.length*100)}%"></span></div><small>Material inicial enviado: ${esc(c.trainingMaterialSentAt||"Sin registrar")}</small></div>${canManage?`<div class="training-material"><label>Fecha de envío del programa PDF <input type="date" id="trainingMaterialSentAt" value="${esc(c.trainingMaterialSentAt||"")}"></label><button type="button" class="button primary small" id="saveCollaboratorTraining">Guardar seguimiento</button></div>`:""}<div class="training-track-grid">${training}</div></section>
      <section data-collab-pane="trayectoria" hidden><div class="role-history">${history}</div></section>
      <div class="modal-actions">${canManage?`<button class="button primary" id="editCollaborator">Editar</button><button class="button secondary" id="toggleCollaborator">${c.status==='Activo'?'Suspender':'Reactivar'} acceso</button><button class="button danger" id="archiveCollaborator">Archivar</button><button class="button danger ghost" id="deleteCollaborator">Eliminar definitivamente</button>`:''}<button class="button secondary" data-close-modal>Cerrar</button></div>`);
    document.querySelectorAll('[data-collab-tab]').forEach(btn=>btn.onclick=()=>{document.querySelectorAll('[data-collab-tab]').forEach(x=>x.classList.toggle('is-active',x===btn));document.querySelectorAll('[data-collab-pane]').forEach(p=>p.hidden=p.dataset.collabPane!==btn.dataset.collabTab)});
    if(!canManage)return;
    document.getElementById('saveCollaboratorTraining')?.addEventListener('click',async()=>{
      const details={...(c.trainingDetails||{})};
      const next={...(c.training||{})};
      for(const cap of CAPABILITIES){
        const find=attr=>document.querySelector('[data-'+attr+'="'+cap+'"]');
        const status=find('training-status')?.value||'Pendiente';
        const evidence=(find('training-evidence')?.value||'').trim();
        if(evidence){try{const url=new URL(evidence);if(!['http:','https:'].includes(url.protocol))throw Error('invalid')}catch(_){toast('Revisá el enlace de evidencia de '+cap);return}}
        next[cap]=status;
        details[cap]={startDate:find('training-start')?.value||'',completedAt:find('training-done')?.value||'',evidence,notes:find('training-notes')?.value||'',updatedAt:new Date().toISOString()};
      }
      c.training=next;c.trainingDetails=details;
      c.trainingMaterialSentAt=document.getElementById('trainingMaterialSentAt')?.value||'';
      saveState();
      try{if(window.CVStudioRealBridge?.updateCollaboratorAuth)await window.CVStudioRealBridge.updateCollaboratorAuth(c)}
      catch(e){toast('Guardado en este navegador; sincronización remota pendiente: '+(e?.message||'Error'));return}
      openCollaboratorManager(c);
      document.querySelector('[data-collab-tab="formacion"]')?.click();
      toast('Seguimiento de capacitación guardado.');
    });
    document.getElementById('editCollaborator').onclick=()=>modalEditCollaborator(c);
    document.getElementById('toggleCollaborator').onclick=async()=>{c.status=c.status==='Activo'?'Suspendido':'Activo';c.authStatus=c.status;saveState();await window.CVStudioRealBridge?.updateCollaboratorAuth?.(c).catch(console.error);closeModal();openModule('colaboradores');};
    document.getElementById('archiveCollaborator').onclick=()=>{if(confirm(`¿Archivar a ${c.name}? Se conserva todo su historial.`)){c.status='Archivado';c.authStatus='Inactivo';c.archivedAt=new Date().toISOString();saveState();window.CVStudioRealBridge?.updateCollaboratorAuth?.(c).catch(console.error);closeModal();openModule('colaboradores');}};
    document.getElementById('deleteCollaborator').onclick=async()=>{if(!confirm(`ELIMINACIÓN DEFINITIVA: ¿eliminar el acceso de ${c.name}? El historial de trabajos y comisiones se conservará.`))return;await window.CVStudioRealBridge?.deleteCollaboratorAuth?.(c).catch(e=>{throw e});state.collaborators=state.collaborators.filter(x=>x.id!==c.id);saveState();closeModal();openModule('colaboradores');toast('Colaborador eliminado; historial operativo conservado.');};
  }
  function modalEditCollaborator(c){
    showForm('Editar colaborador','Actualizá identidad, nivel, comisión, permisos y plan de capacitación.',input('name','Nombre y apellido','text',c.name)+input('email','Correo corporativo','email',c.email)+select('role','Nivel',LEVELS,c.role)+input('commission','Comisión (%)','number',c.commission)+input('birthDate','Fecha de nacimiento','date',c.birthDate||'',false)+input('startDate','Fecha de ingreso','date',c.startDate||'')+select('status','Estado',['Activo','Ausente','Suspendido','Archivado'],c.status||'Activo')+`<fieldset class="capability-field"><legend>Capacidades habilitadas</legend>${CAPABILITIES.map(cap=>`<label class="check-line"><input type="checkbox" name="capability" value="${esc(cap)}" ${(c.capabilities||[]).includes(cap)?'checked':''}> ${esc(cap)}</label>`).join('')}</fieldset><fieldset class="capability-field"><legend>Estado de capacitación</legend>${CAPABILITIES.map(cap=>`<label class="training-select"><span>${esc(cap)}</span><select name="training:${esc(cap)}">${['Pendiente','En curso','En revisión','Aprobado','Requiere corrección'].map(opt=>`<option ${(c.training?.[cap]==='En progreso'?'En curso':c.training?.[cap]==='Habilitado'?'Aprobado':(c.training?.[cap]||'Pendiente'))===opt?'selected':''}>${opt}</option>`).join('')}</select></label>`).join('')}</fieldset><fieldset class="capability-field permission-field"><legend>Permisos por módulo y acción</legend>${permissionsHtml(c)}</fieldset>`,'Guardar cambios',async data=>{
      const previous=c.role; const next=String(data.get('role'));c.name=String(data.get('name')).trim();c.email=String(data.get('email')).trim().toLowerCase();c.role=next;c.commission=Number(data.get('commission'));c.birthDate=String(data.get('birthDate')||'');c.startDate=String(data.get('startDate')||'');c.status=String(data.get('status'));c.capabilities=data.getAll('capability').map(String);c.permissions=data.getAll('permission').map(String);c.training=Object.fromEntries(CAPABILITIES.map(cap=>[cap,String(data.get(`training:${cap}`)||'Pendiente')]));if(previous!==next)c.roleHistory=[...(c.roleHistory||[]),{from:previous,to:next,commission:c.commission,at:new Date().toISOString(),by:'Director'}];saveState();await window.CVStudioRealBridge?.updateCollaboratorAuth?.(c).catch(e=>toast(e.message));closeModal();openModule('colaboradores');toast('Colaborador, permisos y capacitación actualizados.');
    });
    const role=document.querySelector('#opsForm [name="role"]'),commission=document.querySelector('#opsForm [name="commission"]');role?.addEventListener('change',()=>{commission.value=window.CVSTUDIO_LEVELS[role.value]?.commission||commission.value;const defaults=new Set(permissionsForRole(role.value));document.querySelectorAll('#opsForm input[name="permission"]').forEach(input=>input.checked=defaults.has(input.value));});
  }
  function modalCreateCollaboratorOperational() {
    const roles=['Aprendiz','Operario','Líder','Supervisor','Director'];
    showForm('Nuevo colaborador','El correo se genera desde el nombre. La contraseña será temporal y deberá cambiarse en el primer ingreso.',
      input('name','Nombre y apellido')+
      input('email','Correo corporativo','email','')+
      select('role','Nivel',roles,'Aprendiz')+
      input('commission','Comisión base (%)','number','10')+
      input('birthDate','Fecha de nacimiento','date','',false)+
      input('startDate','Fecha de ingreso','date',new Date().toISOString().slice(0,10))+
      select('status','Estado',['Activo','Inactivo'],'Activo')+
      passwordInput('temporaryPassword','Contraseña temporal',''),
      'Crear colaborador', async (data,form)=>{
        const name=String(data.get('name')||'').trim();
        const email=String(data.get('email')||'').trim().toLowerCase();
        const password=String(data.get('temporaryPassword')||'');
        if(name.split(/\s+/).length<2){ toast('Ingresá nombre y apellido.'); return; }
        if(!email.endsWith('@cvstudio.com.ar')) { toast('El correo debe terminar en @cvstudio.com.ar'); return; }
        if(password.length<10){ toast('La contraseña temporal debe tener al menos 10 caracteres.'); return; }
        if(state.collaborators.some(c=>String(c.email).toLowerCase()===email)){ toast('Ya existe un colaborador con ese correo.'); return; }
        const submit=form.querySelector('button[type="submit"]'); submit.disabled=true; submit.textContent='Creando acceso…';
        try{
          if(!window.CVStudioRealBridge?.createCollaboratorAuth) throw new Error('El servicio de autenticación todavía no está disponible.');
          const auth=await window.CVStudioRealBridge.createCollaboratorAuth({fullName:name,email,password,role:String(data.get('role')),commission:Number(data.get('commission')||20),status:String(data.get('status')||'Activo')});
          const collaborator={id:nextId(state.collaborators),authUserId:auth.user.id,name,email,role:String(data.get('role')),commission:Number(data.get('commission')||20),birthDate:String(data.get('birthDate')||''),startDate:String(data.get('startDate')||''),status:String(data.get('status')||'Activo'),authStatus:'Activo',mustChangePassword:true,presenceStatus:'offline',lastSeen:null,permissions:permissionsForRole(String(data.get('role'))),capabilities:[],training:{},roleHistory:[{from:null,to:String(data.get('role')),commission:Number(data.get('commission')||10),at:new Date().toISOString(),by:'Director'}],createdAt:new Date().toISOString()};
          state.collaborators.push(collaborator);
          addActivity('settings','Colaborador y acceso creados',`${name} · ${collaborator.role}`);
          saveState();
          openModal(`<h2 id="modalTitle">Colaborador creado</h2><p style="color:var(--muted)">Entregale estas credenciales de forma privada. La contraseña deberá cambiarse en el primer ingreso.</p><div class="credentials-card"><div><span>Usuario</span><strong>${esc(email)}</strong></div><div><span>Contraseña temporal</span><strong>${esc(password)}</strong></div><div><span>Rol</span><strong>${esc(collaborator.role)}</strong></div></div><div class="modal-actions"><button class="button secondary" id="copyCredentials">Copiar credenciales</button><button class="button primary" data-close-modal>Finalizar</button></div>`);
          document.getElementById('copyCredentials')?.addEventListener('click',async()=>{await navigator.clipboard.writeText(`CVStudio Argentina\nUsuario: ${email}\nContraseña temporal: ${password}\nAcceso: https://cvstudio.com.ar`);toast('Credenciales copiadas.');});
          openModule('colaboradores');
        }catch(error){
          console.error(error);
          const message = error instanceof TypeError && /fetch/i.test(error.message||'')
            ? 'No se pudo conectar con el Worker de CVStudio. Publicá config/cloudflare-worker-contacto.js y verificá el secret SUPABASE_SERVICE_ROLE_KEY.'
            : (error.message||'No se pudo crear el colaborador.');
          toast(message);
          submit.disabled=false; submit.textContent='Crear colaborador';
        }
      });
    const nameInput=document.querySelector('#opsForm [name="name"]');
    const emailInput=document.querySelector('#opsForm [name="email"]');
    if(nameInput&&emailInput){
      const sync=()=>{emailInput.value=corporateEmailFromName(nameInput.value);};
      nameInput.addEventListener('input',sync); nameInput.addEventListener('blur',sync);
    }
    document.querySelectorAll('#opsForm [data-password-toggle]').forEach(button=>button.addEventListener('click',()=>{
      const field=button.closest('.password-field');
      const input=field?.querySelector('input');
      if(!input)return;
      const visible=input.type==='text';
      input.type=visible?'password':'text';
      button.querySelector('[data-eye-open]')?.toggleAttribute('hidden',!visible);
      button.querySelector('[data-eye-closed]')?.toggleAttribute('hidden',visible);
      button.setAttribute('aria-label',visible?'Mostrar contraseña':'Ocultar contraseña');
    }));
  }

  async function ensureRealClient(client) {
    if (client?.realClientId) return client;
    const bridge=window.CVStudioRealBridge;
    if(!bridge?.createRealClient) throw new Error('Supabase todavía no está disponible. Esperá unos segundos y volvé a intentar.');
    const persisted=await bridge.createRealClient({
      name:client.name,
      phone:client.phone||'',
      email:client.email||'',
      city:client.city||'',
      service:canonicalServiceName(client.service),
      responsible:client.responsible||'pablexe',
      source:client.source||'WhatsApp'
    });
    if(!persisted?.clientId||!persisted?.requestId) throw new Error('Supabase no confirmó el alta del cliente.');
    client.realClientId=persisted.clientId;
    client.realRequestId=persisted.requestId;
    client.code=persisted.code||client.code||'';
    client.imported=true;
    saveState();
    return client;
  }

  function modalCreateClient() {
    showForm(
      'Nuevo cliente',
      'Ingresá únicamente los datos iniciales. El cliente completará el resto de la información desde su formulario.',
      input('name','Nombre y apellido') + input('phone','WhatsApp'),
      'Crear cliente',
      async (data,form)=>{
        const name=String(data.get('name')||'').trim();
        const phone=String(data.get('phone')||'').trim();
        if(name.length<3){toast('Ingresá el nombre y apellido del cliente.');return;}
        if(!phone){toast('Ingresá el número de WhatsApp del cliente.');return;}
        const normalizedPhone=normalizeWhatsApp(phone);
        if(state.clients.some(client=>normalizeWhatsApp(client.phone)===normalizedPhone&&client.name.toLowerCase()===name.toLowerCase())){
          toast('Ese cliente ya está cargado.');
          return;
        }
        const submit=form.querySelector('button[type="submit"]');
        submit.disabled=true;
        submit.textContent='Guardando en Supabase…';
        const client={
          id:nextId(state.clients),
          name,
          initials:initials(name),
          service:'Pendiente de definir',
          status:'En proceso',
          color:['#9b5de5','#3b82f6','#35d07f','#ff8a1f'][state.clients.length%4],
          time:'Ahora',
          phone,
          email:'',
          city:'',
          responsible:window.CVStudioAccess?.level==='Aprendiz'?(window.CVStudioAccess?.collaborator?.name||'Colaborador CVStudio'):'pablexe',
          createdAt:new Date().toISOString(),
          source:'WhatsApp'
        };
        try{
          await ensureRealClient(client);
          state.clients.unshift(client);
          addActivity('client','Nuevo cliente registrado',`${name} · confirmado en Supabase`,client.id);
          saveState();
          selectedClient=client;
          closeModal();
          toast('Cliente guardado en Supabase. Ya podés enviarle el formulario o solicitar la firma.');
          openModule('clientes');
        }catch(error){
          console.error('[CVStudio] No se pudo crear el cliente:',error);
          toast(error.message||'No se pudo guardar el cliente en Supabase. No se creó un registro local incompleto.');
          submit.disabled=false;
          submit.textContent='Crear cliente';
        }
      }
    );
  }

  function currentClientOperational(){
    return state.clients.find(c=>c.id===selectedClient?.id) || state.clients[0] || null;
  }
  function normalizeWhatsApp(value){
    let digits=String(value||'').replace(/\D/g,'');
    if(!digits)return '';
    if(digits.startsWith('0'))digits=digits.slice(1);
    if(digits.length===10)digits='54'+digits;
    if(digits.startsWith('15')&&digits.length===12)digits='54'+digits.slice(2);
    return digits;
  }
  function modalEditClientOperational(){
    const client=currentClientOperational(); if(!client){toast('No hay un cliente seleccionado.');return;}
    showForm('Editar cliente','Actualizá únicamente los datos necesarios.',input('name','Nombre y apellido','text',client.name)+input('phone','WhatsApp','text',client.phone||'')+input('email','Correo','email',client.email||'')+input('city','Localidad','text',client.city||'',false)+select('service','Servicio',Object.keys(state.prices),client.service)+select('responsible','Responsable',(state.collaborators||[]).filter(c=>c.status==='Activo').map(c=>c.name),client.responsible||'pablexe'),'Guardar cambios',data=>{
      const name=String(data.get('name')||'').trim(); const email=String(data.get('email')||'').trim().toLowerCase();
      if(name.length<3){toast('Ingresá un nombre válido.');return;}
      if(email && !/^\S+@\S+\.\S+$/.test(email)){toast('Ingresá un correo válido.');return;}
      client.name=name; client.initials=initials(name); client.phone=String(data.get('phone')||'').trim(); client.email=email; client.city=String(data.get('city')||'').trim(); client.service=String(data.get('service')); client.responsible=String(data.get('responsible')); client.time='Ahora';
      state.jobs.filter(j=>j.clientId===client.id).forEach(j=>{j.client=client.name;});
      state.payments.filter(p=>p.clientId===client.id).forEach(p=>{p.client=client.name;});
      addActivity('client','Datos del cliente actualizados',`${client.name} · ${client.service}`,client.id); saveState(); closeModal(); toast('Datos guardados.'); openModule('clientes');
    });
  }
  function openClientAIAssistant(){
    const client=currentClientOperational();
    if(!client){toast('Seleccioná un cliente primero.');return;}
    if(!window.CVStudioCVAI?.setClient){toast('El módulo de redacción no está disponible. Actualizá el panel.');return;}
    window.CVStudioCVAI.setClient(client);
    openModule('asistente-ia');
  }

  function openClientWhatsApp(){
    const client=currentClientOperational(); if(!client){toast('No hay un cliente seleccionado.');return;}
    const number=normalizeWhatsApp(client.phone); if(!number){toast('Este cliente no tiene un número de WhatsApp válido.');return;}
    const message=encodeURIComponent(`Hola ${client.name.split(' ')[0]}, te contactamos desde CVStudio por tu servicio de ${client.service}.`);
    window.open(`https://wa.me/${number}?text=${message}`,'_blank','noopener');
  }
  async function modalSendFormOperational(){
    const client=currentClientOperational(); if(!client){toast('No hay un cliente seleccionado.');return;}
    const webPrices = await window.CVStudioRealBridge?.readPublishedWebPrices?.().catch(() => null);
    if (currentClientOperational()?.id !== client.id) return;
    const webServices = new Set(Object.entries(PRODUCT_SERVICE_NAMES)
      .filter(([id]) => id.startsWith('web-') || id === 'kit-web').map(([, name]) => name));
    const priceForForm = name => webServices.has(name)
      ? webPrices?.[name] ?? SERVICE_DEFAULTS[name]
      : servicePrice(name);
    const services=Object.keys(state.prices).filter(name=>priceForForm(name)>0);
    const initial=services.includes(client.service)?client.service:services[0];
    const formTypeFor=service=>{
      const name=String(service||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      if(name.includes('linkedin')&&!name.includes('cv')) return 'linkedin';
      if(name.includes('logo')) return 'logo';
      if(name.includes('banner')) return 'banner';
      if(name.includes('flyer')) return 'flyer';
      if(name.includes('web')) return 'diseno-web';
      return 'cv-profesional';
    };
    const generate=service=>{
      const formUrl=new URL('https://cvstudio.com.ar/');
      formUrl.searchParams.set('solicitud','1');
      formUrl.searchParams.set('servicio',formTypeFor(service));
      formUrl.searchParams.set('servicio_nombre',service);
      const amount = priceForForm(service);
      formUrl.searchParams.set('precio',String(amount));
      formUrl.searchParams.set('cliente',client.name||'');
      if(client.realClientId) formUrl.searchParams.set('cliente_id',client.realClientId);
      if(client.realRequestId) formUrl.searchParams.set('solicitud_id',client.realRequestId);
      if(client.phone) formUrl.searchParams.set('whatsapp',client.phone);
      if(client.email) formUrl.searchParams.set('email',client.email);
      if(client.city) formUrl.searchParams.set('localidad',client.city);
      const link=formUrl.toString();
      const text=`¡Hola ${client.name.split(' ')[0]}! Gracias por elegir CVStudio. Para comenzar con tu servicio de ${service} (${money(amount)}), completá tus datos desde este enlace: ${link}`;
      return {link,text};
    };
    const first=generate(initial);
    openModal(`<h2 id="modalTitle">Enviar formulario</h2><p style="color:var(--muted)">Seleccioná el servicio contratado. El enlace se actualiza automáticamente con su formulario y precio.</p><div class="form-grid"><label>Cliente<input value="${esc(client.name)}" readonly></label><label>Servicio<select id="clientFormService">${services.map(name=>`<option value="${esc(name)}" ${name===initial?'selected':''}>${esc(name)} — ${money(priceForForm(name))}</option>`).join('')}</select></label><label class="span-2">Enlace<input id="generatedClientFormLink" value="${esc(first.link)}" readonly></label><label class="span-2">Mensaje<textarea id="generatedClientFormMessage" rows="6" readonly>${esc(first.text)}</textarea></label></div><div class="modal-actions"><button class="button secondary" data-close-modal>Cerrar</button><button class="button secondary" id="copyClientForm">Copiar enlace</button><button class="button primary" id="sendClientFormWhatsapp">Abrir WhatsApp</button></div>`);
    const serviceSelect=document.getElementById('clientFormService');
    const linkInput=document.getElementById('generatedClientFormLink');
    const messageInput=document.getElementById('generatedClientFormMessage');
    let current=first;
    const refresh=()=>{current=generate(serviceSelect.value);linkInput.value=current.link;messageInput.value=current.text;client.service=serviceSelect.value;client.time='Ahora';saveState();};
    serviceSelect.addEventListener('change',refresh);
    document.getElementById('copyClientForm')?.addEventListener('click',async()=>{await navigator.clipboard.writeText(current.link);toast('Enlace copiado.');});
    document.getElementById('sendClientFormWhatsapp')?.addEventListener('click',()=>{const number=normalizeWhatsApp(client.phone);if(!number){toast('Cargá un WhatsApp válido en el cliente.');return;}addActivity('client','Formulario enviado',`${client.name} · ${client.service}`,client.id);saveState();window.open(`https://wa.me/${number}?text=${encodeURIComponent(current.text)}`,'_blank','noopener');});
  }
  function uploadClientFile(){
    const client=currentClientOperational(); if(!client){toast('No hay un cliente seleccionado.');return;}
    openFileUploadModal(client);
  }
  function modalClientMoreActions(){
    const client=currentClientOperational(); if(!client){toast('No hay un cliente seleccionado.');return;}
    openModal(`<h2 id="modalTitle">Más acciones</h2><p style="color:var(--muted)">Acciones simples sobre la ficha seleccionada.</p><div class="grid quick-functional" style="grid-template-columns:1fr 1fr"><button class="action-card" data-client-extra="note">Agregar nota</button><button class="action-card" data-client-extra="reassign">Reasignar responsable</button><button class="action-card" data-client-extra="archive">Archivar cliente</button><button class="action-card danger" data-client-extra="delete">Eliminar cliente</button></div><div class="modal-actions"><button class="button secondary" data-close-modal>Cerrar</button></div>`);
    document.querySelector('[data-client-extra="note"]')?.addEventListener('click',()=>{closeModal();showForm('Agregar nota',`Seguimiento interno de ${client.name}.`,textarea('note','Nota interna',3),'Guardar nota',data=>{const note=String(data.get('note')||'').trim();if(!note){toast('Escribí una nota.');return;}addActivity('client','Nota de seguimiento',`${client.name}: ${note}`,client.id);saveState();closeModal();openModule('clientes');toast('Nota guardada.');});});
    document.querySelector('[data-client-extra="reassign"]')?.addEventListener('click',()=>{closeModal();showForm('Reasignar responsable',`Cliente: ${client.name}`,select('responsible','Responsable',(state.collaborators||[]).filter(c=>c.status==='Activo').map(c=>c.name),client.responsible||'pablexe'),'Guardar',data=>{client.responsible=String(data.get('responsible'));state.jobs.filter(j=>j.clientId===client.id&&j.stage!=='Entregado').forEach(j=>j.responsible=client.responsible);addActivity('client','Responsable actualizado',`${client.name} · ${client.responsible}`,client.id);saveState();closeModal();openModule('clientes');toast('Responsable actualizado.');});});
    document.querySelector('[data-client-extra="archive"]')?.addEventListener('click',()=>{if(!confirm(`¿Archivar a ${client.name}?`))return;client.status='Archivado';client.time='Ahora';addActivity('client','Cliente archivado',client.name,client.id);saveState();closeModal();openModule('clientes');toast('Cliente archivado.');});
    document.querySelector('[data-client-extra="delete"]')?.addEventListener('click',()=>{if(!confirm(`¿Eliminar definitivamente a ${client.name}? Esta acción no se puede deshacer.`))return;const ref=client.realRequestId||client.realOrderId;if(ref)state.hiddenClientRefs=[...new Set([...(state.hiddenClientRefs||[]),String(ref)])];state.clients=state.clients.filter(c=>c.id!==client.id);state.jobs=state.jobs.filter(j=>j.clientId!==client.id);state.payments=state.payments.filter(p=>p.clientId!==client.id);state.executions=state.executions.filter(x=>x.clientId!==client.id);state.activities=state.activities.filter(a=>a.clientId!==client.id);selectedClient=state.clients[0]||null;saveState();closeModal();openModule('clientes');toast('Cliente eliminado de la bandeja.');});
  }

  function modalPayment() {
    const defaultClient=state.clients.find(c=>c.id===selectedClient?.id) || state.clients[0];
    if(!defaultClient){toast('Primero creá un cliente.');return;}
    const clientOptions=state.clients.map(c=>({value:String(c.id),label:c.name}));
    showForm('Registrar pago','Simula el ingreso centralizado a Mercado Pago alias cvstudio.ar.',select('clientId','Cliente',clientOptions,String(defaultClient.id))+select('service','Servicio',Object.keys(state.prices),defaultClient.service)+input('amount','Importe calculado','number',servicePrice(defaultClient.service))+select('status','Estado',['Confirmado','Pendiente'],'Confirmado')+select('source','Canal de origen',['WhatsApp','Web','Facebook','Instagram','Mercado Libre','Referido','Otro'],'WhatsApp'),'Registrar pago',data=>{
      const client=state.clients.find(c=>c.id===Number(data.get('clientId')));
      const service=canonicalServiceName(data.get('service')), amount=servicePrice(service), status=data.get('status');
      if(!client){toast('No se encontró el cliente seleccionado.');return;}
      if(amount<=0){toast('El servicio seleccionado no tiene un precio válido.');return;}
      if(status==='Confirmado' && state.payments.some(p=>p.clientId===client.id&&p.status==='Confirmado')){toast('Este cliente ya tiene un pago confirmado.');return;}
      const payment={id:nextId(state.payments),clientId:client.id,client:client.name,service,amount,status,source:data.get('source'),paymentMethod:'Mercado Pago',alias:'cvstudio.ar',priceSnapshot:amount,createdAt:new Date().toISOString()};
      state.payments.push(payment); client.service=payment.service; client.status=payment.status==='Confirmado'?'En proceso':'Esperando pago'; client.time='Ahora'; addActivity('payment',payment.status==='Confirmado'?'Pago confirmado':'Pago pendiente',`${client.name} · ${payment.service} · ${money(payment.amount)} · Mercado Pago · canal ${payment.source}`,client.id); saveState(); closeModal(); toast('Pago registrado; fondos y estadísticas recalculados.'); openModule(currentModule);
    });
    const form=document.getElementById('opsForm');
    const clientSelect=form.elements.clientId, serviceSelect=form.elements.service, amountInput=form.elements.amount;
    amountInput.readOnly=true;
    amountInput.title='El importe se calcula desde Servicios y precios';
    const syncFromClient=()=>{const client=state.clients.find(c=>c.id===Number(clientSelect.value));if(!client)return;serviceSelect.value=client.service;amountInput.value=servicePrice(client.service);};
    const syncFromService=()=>{amountInput.value=servicePrice(serviceSelect.value);};
    clientSelect.addEventListener('change',syncFromClient);
    serviceSelect.addEventListener('change',syncFromService);
  }
  function modalCreateJob() {
    const defaultClient=state.clients.find(c=>c.id===selectedClient?.id) || state.clients[0];
    if(!defaultClient){toast('Primero creá un cliente.');return;}
    showForm('Nuevo trabajo','El proyecto quedará asociado directamente a la ficha del cliente y a su calendario.',select('clientId','Cliente',state.clients.map(c=>({value:String(c.id),label:c.name})),String(defaultClient.id))+select('service','Servicio',Object.keys(state.prices),defaultClient.service)+select('responsible','Responsable',(state.collaborators||[]).filter(c=>c.status==='Activo').map(c=>c.name),defaultClient.responsible||'pablexe')+input('due','Entrega estimada','date','2026-08-08')+select('stage','Etapa',['En producción','En revisión','Pausado'],'En producción'),'Crear trabajo',data=>{
      const client=state.clients.find(c=>c.id===Number(data.get('clientId')));
      if(!client){toast('No se encontró el cliente seleccionado.');return;}
      const job={id:nextId(state.jobs),clientId:client.id,client:client.name,service:canonicalServiceName(data.get('service')),stage:data.get('stage'),progress:data.get('stage')==='En revisión'?70:10,responsible:data.get('responsible'),due:data.get('due'),completedAt:null};
      state.jobs.unshift(job); client.service=job.service; client.status='En proceso'; client.responsible=job.responsible; addActivity('job','Nuevo trabajo creado',`${client.name} · ${job.service}`,client.id); saveState(); closeModal(); toast('Proyecto creado y asociado al cliente.'); openModule('clientes'); if(client.realRequestId)window.CVStudioRealBridge?.updateRequestStatus(client.realRequestId,'En producción',{asignado:job.responsible}).catch(console.error);
    });
    const form=document.getElementById('opsForm');
    const clientSelect=form.elements.clientId, serviceSelect=form.elements.service, responsibleSelect=form.elements.responsible;
    clientSelect.addEventListener('change',()=>{const client=state.clients.find(c=>c.id===Number(clientSelect.value));if(!client)return;serviceSelect.value=client.service;responsibleSelect.value=client.responsible||'pablexe';});
  }
  function registerExecution(job, client) {
    if (!Array.isArray(state.executions)) state.executions=[];
    if (state.executions.some(e=>e.jobId===job.id)) return;
    if (state.executions.some(e=>e.type==='cv-production'&&e.status!=='Rechazado'&&String(e.clientId)===String(job.clientId)&&canonicalServiceName(e.service)===canonicalServiceName(job.service))) return;
    const collaborator=state.collaborators.find(c=>c.name===job.responsible);
    const rate=Number(collaborator?.commission ?? state.rules.colab ?? 0), base=servicePrice(job.service);
    state.executions.push({id:nextId(state.executions),jobId:job.id,clientId:client?.id||job.clientId,client:client?.name||job.client,service:job.service,responsible:job.responsible,baseAmount:base,commissionRate:rate,commissionAmount:base*rate/100,completedAt:job.completedAt||new Date().toISOString(),status:'Pendiente'});
  }

  function modalEditJob(jobId) {
    const job=state.jobs.find(j=>j.id===Number(jobId)); if(!job)return;
    showForm('Actualizar trabajo','El progreso y la etapa impactarán en el cliente y las comisiones.',input('client','Cliente','text',job.client,false)+input('progress','Progreso (%)','number',job.progress)+select('stage','Etapa',['En producción','En revisión','Entregado','Pausado'],job.stage)+select('responsible','Responsable',(state.collaborators||[]).filter(c=>c.status==='Activo').map(c=>c.name),job.responsible)+input('due','Entrega estimada','date',job.due),'Guardar cambios',data=>{
      const requestedStage=data.get('stage');
      const client=state.clients.find(c=>c.id===job.clientId);
      if(requestedStage==='Entregado' && !state.payments.some(p=>p.clientId===job.clientId&&p.status==='Confirmado')){toast('No se puede entregar: el cliente todavía no tiene un pago confirmado.');return;}
      job.progress=Math.max(0,Math.min(100,Number(data.get('progress')))); job.stage=requestedStage; job.responsible=data.get('responsible'); job.due=data.get('due');
      if(job.stage==='Entregado'){job.progress=100;job.completedAt=job.completedAt||new Date().toISOString();if(client)client.status='Esperando confirmación';registerExecution(job, client);addActivity('delivery','Trabajo entregado',`${job.client} · ${job.service}`,job.clientId);} else {job.completedAt=null;if(client)client.status='En proceso';addActivity('job','Trabajo actualizado',`${job.client} · ${job.stage} ${job.progress}%`,job.clientId);}
      saveState();closeModal();toast('Avance del proyecto actualizado.');openModule('clientes'); if(client?.realRequestId)window.CVStudioRealBridge?.updateRequestStatus(client.realRequestId,job.stage==='Entregado'?'Entregado':job.stage,{asignado:job.responsible}).catch(console.error);
    });
  }
  function modalStatus() {
    const client=state.clients.find(c=>c.id===selectedClient?.id); if(!client)return;
    showForm('Cambiar estado','Actualiza el estado visible del cliente.',select('status','Estado',['Nuevo contacto','Servicio seleccionado','Formulario enviado','Formulario recibido','Datos verificados','En redacción','En diseño','Esperando pago','Pago confirmado','Entregado','Esperando confirmación','Corrección solicitada','Terminado','Pausado','Archivado'],client.status),'Guardar estado',data=>{client.status=data.get('status');client.time='Ahora';addActivity('client','Estado de cliente actualizado',`${client.name} · ${client.status}`,client.id);saveState();closeModal();openModule('clientes');if(client.realRequestId)window.CVStudioRealBridge?.updateRequestStatus(client.realRequestId,client.status).catch(console.error);});
  }
  function downloadDataUrl(dataUrl,fileName){const a=document.createElement('a');a.href=dataUrl;a.download=fileName||'firma-cliente.png';document.body.appendChild(a);a.click();a.remove();}
  async function modalSignatureRequest(){
    const client=currentClientOperational();if(!client)return toast('No hay un cliente seleccionado.');
    const bridge=window.CVStudioRealBridge;if(!bridge?.listSignatureRequests)return toast('El módulo de firmas todavía no está conectado.');
    openModal(`<h2>Firma de carta de presentación</h2><p style="color:var(--muted)">Consultando solicitudes de ${esc(client.name)}…</p>`);
    try{
      let clientId=client.realClientId||client.legacySignatureClientId||String(client.id);
      let data=await bridge.listSignatureRequests(clientId);
      if(!data.requests?.length&&!client.realClientId){
        await ensureRealClient(client);
        clientId=client.realClientId;
        data=await bridge.listSignatureRequests(clientId);
      }
      const latest=data.requests?.[0];
      const received=latest?.estado==='recibida',pending=latest?.estado==='pendiente';
      openModal(`<h2>Firma de carta de presentación</h2><p style="color:var(--muted)">Generá un enlace exclusivo para ${esc(client.name)}. La firma recibida estará disponible durante 30 minutos.</p><div class="signature-panel-status"><strong>${latest?`Última solicitud: ${esc(latest.estado)}`:'Todavía no hay solicitudes'}</strong>${latest?.firmado?`<span>Recibida: ${new Date(latest.firmado).toLocaleString('es-AR')}</span>`:''}${received?`<span>Vence: ${new Date(latest.firma_expira).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'})}</span>`:''}</div><div id="signatureLinkResult"></div><div class="modal-actions"><button class="button secondary" data-close-modal>Cerrar</button>${received?`<button class="button primary" id="downloadSignaturePng">Descargar PNG</button>`:`<button class="button primary" id="createSignatureLink">${pending?'Generar nuevo enlace':'Solicitar firma'}</button>`}</div>`);
      document.getElementById('downloadSignaturePng')?.addEventListener('click',async()=>{try{const file=await bridge.downloadSignature(latest.id);downloadDataUrl(file.dataUrl,file.fileName);toast('Firma descargada. Recordá incorporarla antes del vencimiento.');}catch(err){toast(err.message)}});
      document.getElementById('createSignatureLink')?.addEventListener('click',async e=>{
        const button=e.currentTarget,defaultLabel=button.textContent;
        button.disabled=true;button.textContent='Generando…';
        try{
          if(!client.realClientId)await ensureRealClient(client);
          const requestClientId=client.realClientId;
          const result=await bridge.createSignatureRequest({clientId:requestClientId,clientName:client.name,phone:client.phone||'',documentName:'Carta de presentación'}),url=result.signingUrl,number=normalizeWhatsApp(client.phone),message=`Hola ${client.name.split(' ')[0]}, ya podés firmar tu carta de presentación desde este enlace exclusivo de CVStudio:\n\n${url}\n\nLa firma será utilizada únicamente en tu documento y se eliminará automáticamente 30 minutos después de enviarla.`;
          document.getElementById('signatureLinkResult').innerHTML=`<div class="signature-link-box"><strong>Enlace exclusivo generado</strong><input id="signatureGeneratedUrl" value="${esc(url)}" readonly><div><button class="button secondary small" id="copySignatureUrl">Copiar enlace</button>${number?`<a class="button primary small" href="https://wa.me/${number}?text=${encodeURIComponent(message)}" target="_blank" rel="noopener">Enviar por WhatsApp</a>`:''}</div></div>`;
          document.querySelector('.signature-panel-status').innerHTML='<strong>Enlace generado · pendiente de firma</strong><span>La recepción se verá directamente en este panel.</span>';
          document.getElementById('copySignatureUrl').onclick=()=>navigator.clipboard.writeText(url).then(()=>toast('Enlace copiado.'));
          button.hidden=true;
          addActivity('client','Firma solicitada',`${client.name} · Carta de presentación`,client.id);saveState();
        }catch(err){toast(err.message);button.disabled=false;button.textContent=defaultLabel;}
      });
    }catch(err){openModal(`<h2>No se pudo abrir Firmas</h2><p style="color:var(--muted)">${esc(err.message)}</p><div class="modal-actions"><button class="button secondary" data-close-modal>Cerrar</button></div>`);}
  }
  function modalPricesOperational() {
    showForm('Editar precios','Los cambios se confirman contra el catálogo publicado antes de informar que fueron guardados.',Object.entries(state.prices).map(([name,value])=>input('price_'+encodeURIComponent(name),name,'number',value)).join(''),'Guardar precios',async(data,form)=>{
      const prices={};
      for(const name of Object.keys(state.prices)){
        const value=Number(data.get('price_'+encodeURIComponent(name)));
        if(!Number.isInteger(value)||value<1||value>10000000){toast('Ingresá importes enteros mayores que cero.');return;}
        if(value!==Number(state.prices[name]))prices[name]=value;
      }
      if(!Object.keys(prices).length){closeModal();return;}
      const button=form.querySelector('[type="submit"]');button.disabled=true;button.textContent='Guardando y verificando…';
      form.querySelector('[data-price-error]')?.remove();
      try{
        if(!window.CVStudioRealBridge)throw new Error('La conexión de precios no está disponible.');
        const result=await window.CVStudioRealBridge.updatePrices(prices);
        state.prices={...state.prices,...prices};
        addActivity('settings','Precios actualizados','Guardado confirmado en el catálogo');saveState();closeModal();openModule('administracion');
        const failures=(result.sync||[]).filter(x=>x.state!=='synced');
        toast(failures.length?'Precios publicados. Revisá la conexión de Tiendanube.':'Precios guardados y verificados en la web.');
      }catch(error){
        console.error(error);const message=document.createElement('p');message.dataset.priceError='';message.setAttribute('role','alert');message.style.cssText='grid-column:1/-1;color:#ff8193';message.textContent='No se confirmó el cambio: '+error.message;form.appendChild(message);
      }finally{button.disabled=false;button.textContent='Guardar precios';}
    });
  }
  window.CVStudioFinancePrices = modalPricesOperational;

  function modalExpense() {
    showForm('Registrar gasto publicitario','Se descontará de la Caja Publicidad / Fondo de Crecimiento.',input('description','Descripción')+input('amount','Importe','number','5000')+select('category','Fondo',['Fondo de Crecimiento'],'Fondo de Crecimiento'),'Registrar gasto',data=>{state.expenses.push({id:nextId(state.expenses),category:data.get('category'),description:data.get('description'),amount:Number(data.get('amount')),createdAt:new Date().toISOString()});addActivity('settings','Gasto publicitario registrado',`${data.get('description')} · ${money(Number(data.get('amount')))}`);saveState();closeModal();openModule('administracion');});
  }

  const oldHandleAction = handleAction;
  handleAction = function(action,el) {
    if(window.CVStudioAccess?.ready&&!window.CVStudioAccess.canAction(action)){toast('Tu nivel no permite realizar esta acción.');return;}
    if(action==='new-client') return modalCreateClient();
    if(action==='edit-client') return modalEditClientOperational();
    if(action==='open-whatsapp') return openClientWhatsApp();
    if(action==='send-form') return modalSendFormOperational();
    if(action==='signature-request') return modalSignatureRequest();
    if(action==='upload-file') return uploadClientFile();
    if(action==='register-payment') return modalPayment();
    if(action==='new-job') return modalCreateJob();
    if(action==='ai-cv')return openClientAIAssistant();
    if(action==='copy-client-sheet'){const client=currentClientOperational();if(!client)return;const sheet=buildClientCopySheet(client);navigator.clipboard.writeText(sheet).then(()=>toast('Ficha copiada y lista para pegar en ChatGPT.')).catch(()=>toast('No se pudo copiar la ficha.'));return;}
    if(action==='more-actions') return modalClientMoreActions();
    if(action==='job-detail') return modalEditJob(el.closest('[data-job-id]')?.dataset.jobId);
    if(action==='change-status') return modalStatus();
    if(action==='web-commerce-tools'){document.dispatchEvent(new Event('cvstudio:web-commerce-admin'));return;}
    if(action==='edit-prices') return modalPricesOperational();
    if(action==='register-expense') return modalExpense();
    if(action==='new-calendar-item') return modalCalendarItem();
    if(action==='save-funds') {
      const values={}; document.querySelectorAll('input[data-fund]').forEach(i=>values[i.dataset.fund]=Number(i.value));
      const total=Object.values(values).reduce((a,b)=>a+b,0);
      if(total!==100){toast(`Los porcentajes deben sumar 100%. Actualmente suman ${total}%.`);return;}
      state.rules=values;addActivity('settings','Reglas administrativas actualizadas',`Colab. ${values.colab}% · Crecimiento ${values.growth}% · Reserva ${values.reserve}% · Empresa ${values.company}%`);saveState();openModule('administracion');return;
    }
    if(action==='deliver-work') {
      const client=state.clients.find(c=>c.id===selectedClient?.id); const job=state.jobs.find(j=>j.clientId===client?.id && j.stage!=='Entregado');
      if(!job){toast('Este cliente no tiene un trabajo activo.');return;}
      const paid=state.payments.some(p=>p.clientId===client.id&&p.status==='Confirmado');
      if(!paid){toast('Entrega bloqueada: todavía no hay pago confirmado.');return;}
      job.stage='Entregado';job.progress=100;job.completedAt=new Date().toISOString();client.status='Esperando confirmación';registerExecution(job,client);addActivity('delivery','Trabajo entregado',`${client.name} · ${job.service}`,client.id);saveState();toast('Trabajo entregado y comisión registrada.');openModule('clientes');if(client.realRequestId)window.CVStudioRealBridge?.updateRequestStatus(client.realRequestId,'Entregado').catch(console.error);const rp=state.payments.find(p=>p.clientId===client.id&&p.realOrderId);if(rp)window.CVStudioRealBridge?.updateOrderStatus(rp.realOrderId,'Entregado').catch(console.error);return;
    }
    if(action==='reset-demo') return resetState();
    return oldHandleAction(action,el);
  };

  // Reemplaza acciones rápidas genéricas por acciones funcionales.
  const quick=document.getElementById('quickActions');
  quick.onclick=()=>{if(window.CVStudioAccess?.owner!==true){toast('Acción exclusiva de Dirección.');return;}openModal(`<h2 id="modalTitle">Acciones rápidas</h2><p style="color:var(--muted)">Accesos directos a las operaciones más utilizadas.</p><div class="grid quick-functional" style="grid-template-columns:1fr 1fr"><button class="action-card" data-quick="client">+ Nuevo cliente</button><button class="action-card" data-quick="payment">+ Registrar pago</button><button class="action-card" data-quick="job">+ Nuevo trabajo</button><button class="action-card" data-quick="sync">Sincronizar datos</button></div>`);}
  document.addEventListener('click',event=>{
    const btn=event.target.closest('[data-quick]');if(!btn)return;
    closeModal();
    if(btn.dataset.quick==='client')modalCreateClient();
    if(btn.dataset.quick==='payment')modalPayment();
    if(btn.dataset.quick==='job')modalCreateJob();
    if(btn.dataset.quick==='reset')resetState();
  });

  const notificationButton=document.getElementById('notificationButton');
  const notificationCount=document.getElementById('notificationCount');
  const readSeenFormAlerts=()=>{try{return new Set(JSON.parse(localStorage.getItem(FORM_ALERTS_SEEN_KEY)||'[]'));}catch(_){return new Set();}};
  const formAlertId=client=>String(client?.realRequestId||client?.code||client?.id||'');
  const unreadFormAlerts=()=>{
    const threshold=Date.parse(FORM_ALERTS_START_AT),seen=readSeenFormAlerts();
    return (state.clients||[]).filter(client=>{
      const created=Date.parse(client.createdAt||client.time||0);
      return client.imported&&formAlertId(client)&&Number.isFinite(created)&&created>=threshold&&!seen.has(formAlertId(client));
    }).sort((a,b)=>new Date(b.createdAt||b.time||0)-new Date(a.createdAt||a.time||0));
  };
  function updateFormNotificationBadge(announce=false){
    const count=unreadFormAlerts().length+(window.CVStudioSyncHealth?.count()||0)+(window.CVStudioBrandSecurity?.count()||0);
    if(notificationCount){notificationCount.textContent=String(count);notificationCount.hidden=count===0;}
    notificationButton?.classList.toggle('is-read',!count);
    if(announce&&count>lastFormAlertCount)toast(count===1?'Nuevo formulario recibido.':`${count} formularios nuevos recibidos.`);
    lastFormAlertCount=count;
  }
  if(notificationButton) notificationButton.onclick=()=>{
    const forms=unreadFormAlerts(),activityItems=(state.activities||[]).slice(0,Math.max(0,5-forms.length));
    const formContent=forms.map(client=>`<div class="header-notification-item"><span style="--c:#ffd23f">${icon('file')}</span><div><strong>Nuevo formulario: ${esc(client.name)}</strong><small>${esc(client.service||'Solicitud web')}${client.files?.length?` · ${client.files.length} archivo(s)`:''}</small></div><time>${formatDateTime(client.createdAt||client.time)}</time></div>`).join('');
    const activityContent=activityItems.map(item=>`<div class="header-notification-item"><span style="--c:${activityColor(item.type)}">${icon(typeIcon(item.type))}</span><div><strong>${esc(item.title)}</strong><small>${esc(item.detail)}</small></div><time>${formatDateTime(item.at||item.createdAt)}</time></div>`).join('');
    const syncContent=window.CVStudioSyncHealth?.count()?window.CVStudioSyncHealth.html():'';
    const brandCount=window.CVStudioBrandSecurity?.count()||0;
    const brandContent=brandCount?`<div class="header-notification-item"><span style="--c:#78a7f4">${icon('shield-lock')}</span><div><strong>Seguridad y Protección de Marca</strong><button class="button secondary" type="button" id="openBrandAlerts">Ver avisos (${brandCount})</button></div></div>`:'';
    const content=syncContent+brandContent+(formContent||activityContent||`<div class="header-notification-item"><span style="--c:#35d07f">${icon('database')}</span><div><strong>Sin formularios nuevos</strong><small>${esc(window.CVStudioSyncHealth?.summary()||'Conexión sin verificar')}</small></div></div>`);
    openModal(`<div class="header-modal-title"><div><span class="header-modal-icon">${icon('bell')}</span><h2 id="modalTitle">Notificaciones</h2></div><small>Formularios y movimientos recientes</small></div><div class="header-notification-list">${content}</div>`);
    document.getElementById('openBrandAlerts')?.addEventListener('click',()=>{closeModal();window.CVStudioBrandSecurity?.openAlertsTab();});
    if(forms.length){
      const seen=readSeenFormAlerts();forms.forEach(client=>seen.add(formAlertId(client)));
      localStorage.setItem(FORM_ALERTS_SEEN_KEY,JSON.stringify([...seen].slice(-500)));
    }
    notificationButton.classList.add('is-read');updateFormNotificationBadge(false);
  };
  window.addEventListener('cvstudio:sync-health',()=>updateFormNotificationBadge(false));
  window.addEventListener('cvstudio:brand-alerts',()=>updateFormNotificationBadge(false));
  updateFormNotificationBadge(false);

  const miniCalendarHtml=()=>{
    const now=new Date(),year=now.getFullYear(),month=now.getMonth(),events=calendarMonthEvents(year,month),byDay={};
    events.forEach(event=>{const day=parseLocalDate(event.startDate).getDate();if(!byDay[day])byDay[day]=event;});
    const days=['L','M','M','J','V','S','D'].map(day=>`<span class="mini-calendar-name">${day}</span>`).join('');
    const blanks='<span class="mini-calendar-day is-empty"></span>'.repeat((new Date(year,month,1).getDay()+6)%7),monthDays=new Date(year,month+1,0).getDate();
    const dates=Array.from({length:monthDays},(_,index)=>{const day=index+1,event=byDay[day],meta=event?(calendarTypeMeta[event.type]||calendarTypeMeta.reminder):null;return `<button class="mini-calendar-day ${event?'has-event':''} ${day===now.getDate()?'is-today':''}" type="button" ${event?`style="--event:${meta.color}" title="${esc(event.title)}"`:''}><b>${day}</b>${event?'<i></i>':''}</button>`}).join('');
    const monthName=new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric'}).format(now).replace(/^./,l=>l.toUpperCase());
    return `<div class="mini-calendar"><div class="mini-calendar-head"><div><strong>${esc(monthName)}</strong><small>Agenda CVStudio</small></div><span class="status" style="--c:#35d07f">${events.length} eventos</span></div><div class="mini-calendar-grid">${days}${blanks}${dates}</div><div class="mini-calendar-events">${events.slice(0,6).map(event=>{const meta=calendarTypeMeta[event.type]||calendarTypeMeta.reminder;return `<div><i style="--c:${meta.color}"></i><span><b>${parseLocalDate(event.startDate).getDate()}</b>${esc(event.title)}</span><small>${esc(event.status||meta.label)}</small></div>`}).join('')||'<p class="empty-state">Sin actividades este mes.</p>'}</div></div>`;
  };
  const dateChip=document.getElementById('dateChip');
  if(dateChip)dateChip.innerHTML=`<span class="date-glyph"></span>${new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'long',year:'numeric'}).format(new Date())}`;
  if(dateChip) dateChip.onclick=()=>{
    if(window.CVStudioAccess?.ready&&!window.CVStudioAccess.owner){openModule('calendario');return;}
    openModal(`<div class="header-modal-title"><div><span class="header-modal-icon">${icon('calendar')}</span><h2 id="modalTitle">Calendario</h2></div><small>Campañas, cumpleaños, feriados y tareas</small></div>${miniCalendarHtml()}<div class="modal-actions"><button class="button secondary" data-close-modal>Cerrar</button><button class="button primary" id="openFullCalendar">Abrir calendario completo</button></div>`);}

  document.addEventListener('click',event=>{if(event.target.closest('#openFullCalendar')){closeModal();openModule('calendario');}});

  // Actualiza la interfaz en la misma página cuando Supabase o el puente real cambian el estado.
  // Evita recargas completas y bucles de sincronización.
  let refreshQueued = false;
  window.addEventListener('cvstudio:state-updated', () => {
    if (refreshQueued) return;
    refreshQueued = true;
    setTimeout(() => {
      refreshQueued = false;
      state = loadState();
      syncLegacyClients();
      updateFormNotificationBadge(true);
      filesLoaded=false;
      if(!['seguridad-marca','monitoreo-clientes'].includes(currentModule))openModule(currentModule);
    }, 80);
  });

  // Render inicial con datos funcionales.
  openModule(currentModule);
})();
