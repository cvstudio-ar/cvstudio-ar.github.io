(() => {
  'use strict';
  const db = () => window.cvstudioSupabase;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const stamp = new Intl.DateTimeFormat('es-AR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZone:'America/Argentina/Buenos_Aires'});
  const time = value => value ? stamp.format(new Date(value)) : '—';
  const date = value => value ? value.split('-').reverse().join('/') : '—';
  const local = value => value ? new Date(new Date(value).valueOf()-10800000).toISOString().slice(0,16) : '';
  const unwrap = result => {
    if (result.error) throw Object.assign(new Error(result.error.message),{code:result.error.code,status:result.status});
    return result.data;
  };
  const url = input => {
    try {
      const value = new URL(input);
      return ['http:','https:'].includes(value.protocol) && !value.username && !value.password && !value.search && !value.hash ? value.href : '';
    } catch { return ''; }
  };
  const enteredUrl = value => value && url(/^[a-z][a-z0-9+.-]*:\/\//i.test(value)?value:'https://'+value);
  const siteKey = value => value?.replace(/^https?:\/\/(?:www\.)?/,'').replace(/\/+$/,'');
  const publicSite = value => {
    if (!value || value.length>840 || /%(?:0[\da-f]|1[\da-f]|7f|2f|5c)/i.test(value)) return false;
    const site=new URL(value);
    return !site.port && site.hostname.length<=253 &&
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(site.hostname) &&
      !/(?:^|\.)(?:localhost|local|internal|lan|test|example|invalid|onion)$/.test(site.hostname);
  };
  function showFieldError(input,message) {
    const label=input.closest('label');
    let feedback=label.querySelector('[data-cw-field-error]');
    if(!message){
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      feedback?.remove();
      return;
    }
    if(!feedback){
      feedback=document.createElement('small');
      feedback.id='cw-client-error-'+input.name;
      feedback.dataset.cwFieldError='';
      label.append(feedback);
    }
    feedback.textContent=message;
    input.setAttribute('aria-invalid','true');
    input.setAttribute('aria-describedby',feedback.id);
  }
  function clientFormStatus(form,message,error=false) {
    const status=form.querySelector('[data-cw-form-status]');
    status.textContent=message;
    status.classList.toggle('cw-error',error);
  }
  function clientError(error) {
    if(error.code==='23505') return 'Ya existe un cliente con esa URL pública. Buscalo en el listado, incluidos los archivados.';
    if(error.code==='42501') return 'Tu sesión actual no tiene permiso para guardar clientes. Ingresá de nuevo con la cuenta de Dirección.';
    if(error.code==='PGRST301'||error.status===401) return 'Tu sesión venció. Volvé a ingresar antes de guardar.';
    if(error.status===0||error.name==='TypeError') return 'No se pudo conectar con el servidor. Revisá tu conexión y volvé a intentar.';
    if(error.code==='22023'||error.code==='22007'||error.code==='23514') return 'El servidor rechazó los datos. Revisá la URL, las fechas y la autorización de monitoreo.';
    return error.message||'No se pudo guardar el cliente. Volvé a intentar.';
  }
  const link = (label,value) => url(value) ? '<a class="button secondary small" target="_blank" rel="noopener noreferrer" href="'+esc(url(value))+'">'+esc(label)+'</a>' : '';
  const button = (label,action,value='',primary=false) => '<button type="button" class="button '+(primary?'primary':'secondary')+' small" data-cw="'+action+'" data-value="'+esc(value)+'">'+esc(label)+'</button>';
  const statuses = {online:'En línea',down:'Caída confirmada',warning:'Respuesta irregular',maintenance:'Mantenimiento',pending:'Sin verificar',paused:'Pausado',archive:'Archivado'};
  const onMaintenance = row => row.maintenance_from && Date.parse(row.maintenance_from)<=Date.now() && Date.parse(row.maintenance_until)>Date.now();
  const status = row => row.archived_at?'archive':!row.enabled?'paused':onMaintenance(row)?'maintenance':
    row.last_web && Date.parse(row.next_web)<Date.now()-600000?'warning':row.last_web?.state || 'pending';
  const legend = () => '<ul class="cw-legend" aria-label="Leyenda del monitoreo">'+[['online','Operativo'],['warning','Advertencia'],['down','Caída confirmada'],['pending','Sin medición'],['maintenance','Mantenimiento (estado actual)']].map(([tone,label])=>'<li class="cw-'+tone+'"><i></i>'+label+'</li>').join('')+'</ul>';
  const pill = row => {
    const current=status(row);
    const waiting=!row.archived_at&&/^https:\/\/cvstudio\.com\.ar\/demos\/marae\/?$/.test(row.site_url);
    const note=waiting?'<small>🟡 Pendiente de vinculación de dominio · Autenticación personalizada incompatible con el verificador estándar. Bóveda sin validar.</small>':'';

    const label=current==='warning'&&row.last_web?.state!=='warning'?'Comprobación atrasada':statuses[current];
    return note+'<span class="cw-status cw-'+current+'"><i></i>'+label+'</span>';
  };
  const sums = stats => stats.reduce((all,s) => {
    for (const key of Object.keys(all)) all[key]+=Number(s[key]||0);
    return all;
  },{online:0,down:0,warning:0,ms_sum:0,ms_count:0});
  const uptime = s => s.online+s.down ? (100*s.online/(s.online+s.down)).toLocaleString('es-AR',{maximumFractionDigits:2})+' %' : '—';
  const ms = n => Number.isFinite(n) ? Math.round(n)+' ms' : '—';
  const errors = {network:'Conexión fallida',timeout:'Tiempo de espera agotado',dns:'Sin resolución pública IPv4',resolver:'Resolvedor no disponible',
    tls:'Validación TLS fallida',address_blocked:'Dirección no permitida',redirect_blocked:'Destino de redirección no autorizado',
    redirect_loop:'Bucle o límite de redirecciones',redirect_no_location:'Redirección sin destino'};
  const bucketSpan = days => (days===1?1:24)*3600000;
  const bucketEnd = days => Math.floor(Date.now()/bucketSpan(days))*bucketSpan(days)+bucketSpan(days);
  const chart = (row,stats,days) => {
    const count=days===1?24:days, span=bucketSpan(days), first=bucketEnd(days)-count*span;
    const buckets=Array.from({length:count},()=>[]);
    for(const item of stats){
      const index=Math.floor((Date.parse(item.bucket)-first)/span);
      buckets[index]?.push(item);
    }
    return '<div data-cw-chart><div class="cw-chart" role="group" aria-label="Historial por '+(days===1?'hora':'día')+'">'+buckets.map((bucket,index)=>{
      const summary=sums(bucket), start=first+index*span, end=start+span;
      const tone=summary.down?'down':summary.warning?'warning':summary.online?'online':'pending';
      const label=time(start)+' · '+statuses[tone]+' · '+summary.online+' en línea, '+summary.warning+' advertencias, '+summary.down+' caídas';
      return '<button type="button" class="cw-'+tone+'" data-cw-sample="'+row.id+'" data-start="'+start+'" data-end="'+end+
        '" data-online="'+summary.online+'" data-warning="'+summary.warning+'" data-down="'+summary.down+
        '" aria-label="'+esc(label)+'" aria-expanded="false" title="'+esc(label)+'"></button>';
    }).join('')+'</div><div data-cw-sample-detail class="cw-sample-detail" aria-live="polite" hidden></div></div>';
  };
  function probeReason(probe){
    if(!probe)return '';
    const error=errors[probe.error]||probe.error;
    if(error)return error;
    if(probe.http!=null && (probe.http<200||probe.http>=400))return 'Respuesta HTTP '+probe.http;
    return '';
  }
  function describeCheck(check){
    const web=check.result?.web;
    if(!web)return check.state==='failed'?'Falló la ejecución del monitor':'Sin resultado';
    const causes=[['Principal',web.apex],['Variante alternativa',web.www]]
      .map(([label,probe])=>probeReason(probe)?label+': '+probeReason(probe):'').filter(Boolean);
    if(causes.length)return causes.join(' · ');
    if(web.state==='warning')return 'El monitor registró una advertencia sin causa adicional en la evidencia.';
    return web.state==='down'?'Caída confirmada por el monitor':'Respuesta operativa';
  }
  function sampleMarkup(check){
    const web=check.result?.web;
    const display=(label,probe)=>{
      if(!probe)return '';
      const hops=probe.hops?.filter(hop=>hop.http!=null).map(hop=>hop.http)||[];
      const http=probe.http==null?(hops.length?'HTTP '+hops.join(' → ')+' → sin respuesta final':'Sin HTTP'):'HTTP '+probe.http;
      return '<span>'+label+' · '+esc(http)+' · '+ms(probe.ms)+'</span>';
    };
    return '<li><strong>'+esc(time(check.finished_at||check.requested_at))+' · '+esc(statuses[web?.state]||'Sin resultado')+
      '</strong>'+display('Principal',web?.apex)+display('Variante alternativa',web?.www)+'<span>'+esc(describeCheck(check))+'</span></li>';
  }
  const fields = [
    ['name','Nombre comercial','text'],['site_url','URL pública','text'],['admin','Panel administrativo','text'],
    ['contact','Nombre de contacto'],['whatsapp','WhatsApp','tel'],['email','Correo electrónico','email'],['hosting','Proveedor de hosting'],
    ['registrar','Proveedor del dominio'],['repo','Repositorio GitHub','text'],['delivered','Fecha de entrega','date'],
    ['expires','Vencimiento del dominio','date'],['category','Categoría'],['notes','Observaciones internas','textarea']
  ];
  const owner = ['owner','Titularidad',['CVStudio Argentina','Cliente','Tercero autorizado','Pendiente de transferencia','Pendiente de configuración']];
  const transfer = ['transfer','Fecha de transferencia','date'];
  const note = ['notes','Observaciones','textarea'];
  const reminderTypes = ['Dominio','Hosting','Certificado TLS','Servicios externos','Mantenimiento','Actualización','Transferencia','Documentación','Accesos','Pago','Compromiso'];
  const entities = {
    mail:['Cuentas de correo',[['email','Correo','email'],['purpose','Uso',['Gmail de desarrollo','Institucional','Panel administrativo','Recuperación','Resend','Otro']],['provider','Proveedor'],['sender','Servicio de envío'],owner,transfer,note]],
    cloudflare:['Cloudflare',[['email','Correo','email'],owner,['account','Cuenta'],['reference','Identificador'],['project','Proyecto'],
      ['services','Servicios',{multi:['Pages','Workers','KV','R2','D1']}],['domain','Dominio'],['url','Dashboard HTTPS','url'],['plan','Plan'],transfer,note]],
    supabase:['Supabase',[['email','Correo','email'],owner,['organization','Organización'],['project','Proyecto'],['reference','Project Reference ID'],
      ['endpoint','URL del proyecto','url'],['url','Dashboard HTTPS','url'],['region','Región'],['plan','Plan'],['services','Servicios',{multi:['Base de datos','Autenticación','Storage','Edge Functions','Cron']}],['created','Creación','date'],transfer,note]],
    github:['GitHub',[['account','Cuenta'],['organization','Organización'],owner,['repository','Repositorio'],['url','URL HTTPS','url'],['branch','Rama principal'],
      ['visibility','Visibilidad',['Privado','Público']],['deployment','Plataforma de despliegue'],['published','Última publicación','date'],transfer,note]],
    domain:['Dominios',[['primary','Tipo',['Principal','Secundario']],['provider','Proveedor'],owner,['account','Cuenta'],['acquired','Adquisición','date'],
      ['due','Vencimiento','date'],['renews','Renovación','date'],['amount','Importe y moneda'],['dns','Servidores DNS','textarea'],transfer,note]],
    hosting:['Hosting',[['provider','Proveedor'],owner,['plan','Plan'],['due','Vencimiento','date'],transfer,note]],
    access:['Referencias privadas',[['url','Inicio de sesión HTTPS','url'],['login','Usuario o correo'],['role','Rol'],owner,
      ['reference','Identificador del elemento en el gestor'],['status','Estado',['Activo','Revocado']]]],
    document:['Documentación',[['category','Tipo',['Presupuesto','Contrato','Comprobante','Manual','Ficha técnica','Instructivo','Respaldo autorizado','Captura','Transferencia']],note]],
    reminder:['Recordatorios',[['category','Tipo',reminderTypes],['due','Fecha de vencimiento','date'],['offsets','Avisos con días de anticipación',{multi:['30','15','7','1']}],
      ['custom','Fecha de aviso personalizada','date'],['status','Estado',['Pendiente','Completado']],note]],
    maintenance:['Intervenciones',[['at','Fecha y hora (Argentina)','datetime-local'],['category','Tipo de actualización'],['reason','Motivo'],['changes','Cambios realizados','textarea'],
      ['responsible','Responsable'],['version','Versión o repositorio'],['status','Estado',['Programado','En curso','Finalizado']],['evidence','Enlace HTTPS a evidencia','url'],note,['next','Próximas tareas','textarea']]],
    delivery:['Ficha de entrega',[['services','Servicios contratados (redacción para el cliente)','textarea'],['functions','Funcionalidades entregadas','textarea'],
      ['responsibilities','Responsabilidades de mantenimiento','textarea']]]
  };
  const tabs = {summary:'Resumen',infra:'Infraestructura',access:'Accesos y credenciales',document:'Documentación',
    reminder:'Recordatorios y vencimientos',maintenance:'Historial de mantenimiento',monitor:'Monitoreo web'};
  const bucket = () => db().storage.from('cvstudio-client-projects');
  const field = ([key,label,type='text'],values,required=false) => {
    const value=values[key] || '';
    const attrs=' name="'+key+'"'+(required?' required':'');
    if(type?.multi) return '<fieldset class="cw-choices"><legend>'+label+'</legend>'+type.multi.map(option =>
      '<label><input type="checkbox"'+attrs+' value="'+esc(option)+'"'+(value.split(',').includes(option)?' checked':'')+'> '+esc(option)+'</label>').join('')+'</fieldset>';
    if(Array.isArray(type)) return '<label>'+label+'<select'+attrs+'><option value="">Seleccionar</option>'+type.map(option =>
      '<option'+(option===value?' selected':'')+'>'+esc(option)+'</option>').join('')+'</select></label>';
    return '<label>'+label+(type==='textarea'?'<textarea'+attrs+' maxlength="2000">'+esc(value)+'</textarea>':'<input type="'+type+'"'+attrs+' maxlength="'+(key==='site_url'?840:key==='name'?120:300)+'" value="'+esc(value)+'">')+'</label>';
  };
  const formData = form => {
    const out={};
    for (const [key,value] of new FormData(form)) {
      if (typeof value!=='string'||!value.trim()) continue;
      const clean=value.trim();
      out[key] = out[key] ? out[key]+','+clean : clean;
    }
    return out;
  };
  async function logo(file) {
    if (!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>4*1024*1024) throw new Error('Elegí una imagen PNG, JPG o WebP de hasta 4 MB.');
    const bitmap=await createImageBitmap(file);
    try {
      const scale=Math.min(1,160/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL('image/webp',0.8);
      if (data.length>50000) throw new Error('Elegí una imagen más liviana.');
      return data;
    } finally { bitmap.close(); }
  }
  async function readPages(query) {
    const result=[];
    for (let start=0;;start+=1000) {
      const page=unwrap(await query().range(start,start+999));
      result.push(...page);
      if(page.length<1000) return result;
    }
  }
  async function calendarEntries() {
    if (!window.CVStudioAccess?.canModule('monitoreo-clientes') || !db()) return [];
    const [sites,items]=await Promise.all([
      db().from('cvstudio_web_targets').select('id,client,last_security').not('site_url','is',null).is('archived_at',null),
      readPages(()=>db().from('cvstudio_web_project_items').select('id,target_id,kind,data').in('kind',['reminder','domain','hosting']).order('id'))
    ]);
    const names=new Map(unwrap(sites).map(row=>[row.id,row.client.name]));
    const deadlines=items.filter(i=>names.has(i.target_id)&&i.data.due&&i.data.status!=='Completado')
      .map(i=>({id:i.id,title:names.get(i.target_id)+' · '+i.data.title,date:i.data.due}));
    for (const site of unwrap(sites)) {
      if (site.client.expires && !items.some(i=>i.target_id===site.id && i.kind==='domain' && i.data.due===site.client.expires))
        deadlines.push({id:site.id+'-domain',title:site.client.name+' · Vencimiento registrado del dominio',date:site.client.expires});
      if (site.last_security?.tls?.valid && site.last_security.tls.expires)
        deadlines.push({id:site.id+'-tls',title:site.client.name+' · Vencimiento TLS',date:site.last_security.tls.expires.slice(0,10)});
    }
    return deadlines.map(item=>({...item,startDate:item.date,endDate:item.date,type:'projectDeadline',source:'web-client',status:'Programado'}));
  }
  window.CVStudioClientProjects = {render:()=>'<section data-cw-root class="cw-root" aria-label="Clientes y monitoreo web"></section>',bind,calendarEntries};

  function bind(container) {
    const root=container.querySelector('[data-cw-root]');
    if (!root || !window.CVStudioAccess?.canModule('monitoreo-clientes')) return;
    let targets=[], stats=[], alerts=[], items=[], checks=[], events=[], detailStats=[], current=null, tab='summary';
    let mask='all', order='asc', view='grid', search='', days=1, message='', busy=false, showDemos=false;
    const selected = () => targets.find(row=>row.id===current);
    const clientAlerts = id => alerts.filter(a=>!id||a.data.clientTarget===id);
    const pending = a => a.data.status==='Pendiente';
    const confirmed = () => targets.filter(row=>!row.commercial_demo);
    const statsFor = id => stats.filter(s=>s.target_id===id);
    function rowCard(row) {
      const info=row.client;
      const avatar=info.logo&&/^data:image\/(webp|png|jpeg);base64,/.test(info.logo)
        ? '<img class="cw-logo" alt="" src="'+esc(info.logo)+'">' : '<span class="cw-logo">'+esc(info.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase())+'</span>';
      return '<article class="cw-card"><div class="cw-heading">'+avatar+'<div><h3>'+esc(info.name)+'</h3><p>'+esc(row.hostname)+'</p></div>'+pill(row)+'</div>'+
        '<dl class="cw-values"><div><dt>Respuesta</dt><dd>'+ms(row.last_web?.apex?.ms)+'</dd></div><div><dt>Disponibilidad 24 h</dt><dd>'+uptime(sums(statsFor(row.id)))+'</dd></div>'+
        '<div><dt>Última comprobación</dt><dd>'+time(row.last_web?.checkedAt)+'</dd></div></dl>'+chart(row,statsFor(row.id),1)+
        '<div class="cw-actions">'+link('Abrir web',row.site_url)+link('Panel',info.admin)+button('Detalles','open',row.id,true)+button('Configuración','edit',row.id)+'</div></article>';
    }
    function list() {
      const grid=root.querySelector('[data-cw-list]');
      if (!grid) return;
      grid.className='cw-'+view;
      const filtered=targets.filter(row=>Boolean(row.commercial_demo)===showDemos).filter(row=>(mask==='all'?!row.archived_at:status(row)===mask) &&
        (row.client.name+' '+row.hostname).toLocaleLowerCase('es-AR').includes(search.toLocaleLowerCase('es-AR')))
        .sort((a,b)=>a.client.name.localeCompare(b.client.name,'es-AR')*(order==='desc'?-1:1));
      grid.innerHTML=filtered.length?filtered.map(rowCard).join(''):'<div class="cw-box"><h3>'+(targets.length?'No hay resultados':'Todavía no hay clientes registrados')+'</h3><p>'+(targets.length?'Probá con otro filtro.':'Agregá un cliente con una URL pública autorizada para iniciar el seguimiento.')+'</p></div>';
    }
    function figuresMarkup() {
      const live=targets.filter(row=>!row.archived_at&&Boolean(row.commercial_demo)===showDemos);
      const now=sums(stats.filter(s=>live.some(row=>row.id===s.target_id&&row.enabled)));
      const count=key=>live.filter(row=>status(row)===key).length;
      const figures=[['Clientes confirmados',confirmed().filter(row=>!row.archived_at).length],['Webs monitoreadas',live.filter(row=>row.enabled).length],['En línea',count('online')],['Caídas',count('down')],
        ['Advertencias actuales',count('warning')],['En mantenimiento',count('maintenance')],['Respuesta promedio',ms(now.ms_count?now.ms_sum/now.ms_count:null)],
        ['Disponibilidad 24 h',uptime(now)],['Alertas pendientes',alerts.filter(a=>pending(a)&&live.some(row=>row.id===a.data.clientTarget)).length]];
      return figures.map(([label,value])=>'<dl class="cw-box"><dt>'+label+'</dt><dd>'+value+'</dd></dl>').join('');
    }
    function dashboard() {
      return '<header class="cw-box cw-header"><div><h2>Clientes y monitoreo web</h2><p>Proyectos, infraestructura y disponibilidad de sitios públicos autorizados.</p></div><div class="cw-actions">'+
        (showDemos?'':button('Agregar cliente','new','',true))+button('Comprobar sitios habilitados','all')+button('Actualizar','refresh')+'</div></header>'+
        '<div class="cw-figures">'+figuresMarkup()+'</div>'+
        '<nav class="cw-tabs" aria-label="Listados"><button type="button" data-cw="commercial" data-value="clients" aria-pressed="'+!showDemos+'">Clientes confirmados</button><button type="button" data-cw="commercial" data-value="demos" aria-pressed="'+showDemos+'">Demos con monitoreo de clientes</button></nav>'+legend()+
        '<p class="cw-hint">Disponibilidad = comprobaciones en línea ÷ (en línea + caídas confirmadas). Las advertencias y los períodos sin mediciones se muestran por separado.</p>'+
        '<div class="cw-box cw-controls"><label>Buscar<input type="search" data-cw-search value="'+esc(search)+'" placeholder="Nombre o dominio"></label>'+
        '<label>Estado<select data-cw-filter><option value="all">Todos los activos y pausados</option>'+Object.entries(statuses).map(([key,label])=>'<option value="'+key+'"'+(mask===key?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
        '<label>Orden<select data-cw-order><option value="asc">Nombre A–Z</option><option value="desc"'+(order==='desc'?' selected':'')+'>Nombre Z–A</option></select></label>'+
        '<label>Vista<select data-cw-view><option value="grid">Cuadrícula</option><option value="list"'+(view==='list'?' selected':'')+'>Listado</option></select></label></div><div data-cw-list></div>';
    }
    let disposeVault;
    function render() {
      disposeVault?.();
      disposeVault=null;
      root.innerHTML='<p data-cw-message role="status" class="cw-message">'+esc(message)+'</p>'+(selected()?detail(selected()):dashboard())+'<div data-cw-editor></div>';
      const vault=root.querySelector('[data-client-vault]');
      if(vault)disposeVault=window.CVStudioClientVault.bind(vault,current,Boolean(selected().archived_at));
      list();
    }
    async function load(apply=()=>true) {
      const start=new Date(Math.floor((Date.now()-23*3600000)/3600000)*3600000).toISOString();
      const [sites, recent, notifications]=await Promise.all([
        db().from('cvstudio_web_targets').select('*').not('site_url','is',null).order('hostname'),
        db().from('cvstudio_web_stats').select('*').gte('bucket',start),
        db().from('cvstudio_brand_records').select('id,data,created_at').eq('kind','alert').not('data->>clientTarget','is',null).order('created_at',{ascending:false}).limit(500)
      ]);
      const snapshot=[unwrap(sites),unwrap(recent),unwrap(notifications)];
      if(!apply()) return false;
      [targets,stats,alerts]=snapshot;
      return true;
    }
    async function readDetail(row) {
      const start=new Date(bucketEnd(days)-(days===1?24:days)*bucketSpan(days)).toISOString();
      const [fetched,runs,incidents,rollup]=await Promise.all([
        readPages(()=>db().from('cvstudio_web_project_items').select('*').eq('target_id',row.id).order('created_at',{ascending:false}).order('id')),
        db().from('cvstudio_web_checks').select('requested_at,finished_at,scheduled,state,result').eq('target_id',row.id).eq('site_url',row.site_url)
          .gte('requested_at',start).order('requested_at',{ascending:false}).limit(200),
        readPages(()=>db().from('cvstudio_web_client_events').select('*').eq('target_id',row.id)
          .or('ended_at.is.null,ended_at.gte.'+start).order('started_at',{ascending:false}).order('id')),
        readPages(()=>db().from('cvstudio_web_stats').select('*').eq('target_id',row.id).gte('bucket',start).order('bucket'))
      ]);
      items=fetched; checks=unwrap(runs); events=incidents; detailStats=rollup;
    }
    const entries = data => '<dl class="cw-values">'+data.map(([key,value])=>'<div><dt>'+esc(key)+'</dt><dd>'+esc(value || '—')+'</dd></div>').join('')+'</dl>';
    const eventList = kind => {
      const found=events.filter(item=>item.kind===kind);
      return found.length?'<ul class="cw-events">'+found.map(item=>{
        const duration=Math.max(0,Math.round(((item.ended_at?Date.parse(item.ended_at):Date.now())-Date.parse(item.started_at))/60000));
        return '<li>'+time(item.started_at)+' → '+(item.ended_at?time(item.ended_at):'En curso')+
          (kind==='outage'?' · '+duration+' min · '+esc(errors[item.evidence?.error] || item.evidence?.http || ''):'')+'</li>';
      }).join('')+'</ul>':'<p>Sin registros en este período.</p>';
    };
    function evidence(probe) {
      if (!probe) return '<p>Sin comprobación.</p>';
      return entries([['HTTP',probe.http],['Respuesta',ms(probe.ms)],['URL final',probe.finalUrl],['Error',errors[probe.error] || probe.error]])+
        (probe.hops?.length?'<ol class="cw-events">'+probe.hops.map(hop=>'<li>'+esc(hop.url)+' · '+(hop.http||'—')+(hop.location?' → '+esc(hop.location):'')+'</li>').join('')+'</ol>':'');
    }
    function monitor(row) {
      const total=sums(detailStats);
      const recentTls=row.last_web?.apex?.tls;
      const tls=recentTls?.valid ? {...recentTls,expires:recentTls.expires || row.last_security?.tls?.expires} : recentTls;
      return '<section class="cw-box"><div class="cw-header"><div><h3>Disponibilidad observada</h3><p>Las respuestas irregulares y los períodos sin datos se muestran por separado. Las comprobaciones se ejecutan en el servidor.</p></div>'+
        '<label>Período <select data-cw-days>'+[[1,'24 h'],[7,'7 días'],[30,'30 días'],[90,'90 días']].map(([v,l])=>'<option value="'+v+'"'+(v===days?' selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
        '</div>'+entries([['Disponibilidad',uptime(total)],['Comprobaciones en línea',String(total.online)],['Confirmadas como caída',String(total.down)],
          ['Respuestas irregulares',String(total.warning)],['Respuesta promedio',ms(total.ms_count?total.ms_sum/total.ms_count:null)],
          ['Próxima comprobación',row.enabled?time(row.next_web):'Pausada'],
          ['TLS',!tls?'Sin verificar':tls.valid?'Válido':'Validación fallida'],['Vencimiento TLS',tls?.expires?time(tls.expires):'—']])+chart(row,detailStats,days)+
        legend()+'<p class="cw-hint">Los colores del historial resumen cada período. Las advertencias quedan fuera del porcentaje de disponibilidad. El mantenimiento programado se muestra en el estado actual.</p></section>'+
        '<div class="cw-grid"><section class="cw-box"><h3>Última verificación</h3>'+evidence(row.last_web?.apex)+(row.check_www?'<h4>Variante WWW</h4>'+evidence(row.last_web?.www):'')+'</section>'+
        '<section class="cw-box"><h3>Caídas y restablecimientos</h3>'+eventList('outage')+'</section></div>'+
        '<section class="cw-box"><h3>Comprobaciones recientes</h3><p>Se conservan siete días de detalle y 90 de estadísticas. Se muestran hasta 200 comprobaciones recientes.</p>'+
        (checks.length?'<div class="cw-table"><table><thead><tr><th>Fecha (Argentina)</th><th>Resultado</th><th>HTTP</th><th>Respuesta</th><th>Detalle</th></tr></thead><tbody>'+
        checks.map(c=>'<tr><td>'+time(c.finished_at||c.requested_at)+'</td><td>'+esc(statuses[c.result?.web?.state] || (c.state==='failed'?'Ejecución fallida':'En proceso'))+'</td>'+
          '<td>'+esc(c.result?.web?.apex?.http || '—')+'</td><td>'+ms(c.result?.web?.apex?.ms)+'</td><td>'+(c.result?'<details><summary>'+esc(describeCheck(c))+'</summary>'+evidence(c.result.web.apex)+(c.result.web.www?'<h4>Variante alternativa</h4>'+evidence(c.result.web.www):'')+'</details>':esc(describeCheck(c)))+'</td></tr>').join('')+'</tbody></table></div>':'<p>Sin comprobaciones en el período.</p>')+'</section>'+
        '<section class="cw-box"><h3>Alertas asociadas</h3>'+alertList(row.id)+'</section>';
    }
    function alertList(id) {
      const found=clientAlerts(id);
      return found.length?'<ul class="cw-events">'+found.map(item=>'<li><strong>'+esc(item.data.heading)+'</strong> · '+time(item.created_at)+' · '+esc(item.data.status)+
        '<p>'+esc(item.data.notes)+'</p></li>').join('')+'</ul>':'<p>Sin alertas registradas.</p>';
    }
    const displayValue = (value,type) => type==='date'?date(value):type==='datetime-local'?time(value+'-03:00'):value;
    function entityPanel(kind) {
      const [label,definitions]=entities[kind];
      const visible=items.filter(i=>i.kind===kind);
      return '<section class="cw-box"><div class="cw-header"><h3>'+label+'</h3>'+button('Agregar','item-new',kind)+'</div>'+
        (visible.length?visible.map(i=>'<details class="cw-item"><summary><strong>'+esc(i.data.title)+'</strong>'+
          (i.data.owner?' <span>'+esc(i.data.owner)+'</span>':'')+'</summary>'+
          entries(definitions.filter(([key])=>i.data[key]&&key!=='url'&&(kind!=='access'||!['login','reference'].includes(key))).map(([key,title,type])=>[title,displayValue(i.data[key],type)]))+
          '<div class="cw-actions">'+link('Abrir enlace',i.data.url)+link('Ver evidencia',i.data.evidence)+
          (kind==='access'&&i.data.status==='Activo'?button('Consultar referencia','access',i.id):'')+
          (kind==='document'?button('Descargar archivo','download',i.id):'')+button('Editar','item-edit',i.id)+button('Eliminar','item-delete',i.id)+'</div><p data-cw-reveal="'+i.id+'"></p></details>').join(''):'<p>Sin registros.</p>')+'</section>';
    }
    function detail(row) {
      const info=row.client;
      let content;
      if(tab==='monitor') content=monitor(row);
      if(tab==='summary') content='<section class="cw-box"><h3>Información del proyecto</h3>'+
        entries(fields.filter(([key])=>!['site_url','admin','repo','name'].includes(key)).map(([key,label,type])=>[label,displayValue(info[key],type)]))+
        '<div class="cw-actions">'+link('Abrir web',row.site_url)+link('Panel administrativo',info.admin)+link('Repositorio',info.repo)+button('Exportar disponibilidad CSV','csv')+'</div></section>'+
        entityPanel('delivery')+'<div class="cw-actions">'+button('Imprimir ficha de entrega / PDF','print')+'</div>';
      if(tab==='infra') content='<div class="cw-grid">'+['mail','cloudflare','supabase','github','domain','hosting'].map(entityPanel).join('')+'</div>'+
        '<section class="cw-box"><h3>Historial de transferencias</h3><ul class="cw-events">'+items.filter(i=>i.kind==='transfer').map(i=>
          '<li>'+date(i.data.date)+' · '+esc(i.data.title)+' · '+esc(i.data.from || 'Sin titular anterior')+' → '+esc(i.data.to)+'</li>').join('')+'</ul></section>';
      if(tab==='access') content='<section class="cw-box cw-vault" data-client-vault></section>'+
        '<div class="cw-actions">'+button('Generar contraseña','generator')+'</div>'+
        (items.some(item=>item.kind==='access')?entityPanel('access'):'');
      if(tab==='document'||tab==='reminder') content=entityPanel(tab);
      if(tab==='maintenance') content=entityPanel('maintenance')+'<section class="cw-box"><h3>Ventanas de monitoreo</h3>'+eventList('maintenance')+
        button('Programar mantenimiento','edit',row.id)+'</section>';
      return '<header class="cw-box cw-header"><div><h2>'+esc(info.name)+'</h2><p>'+esc(row.site_url)+'</p>'+pill(row)+'</div><div class="cw-actions">'+
        button('Volver al listado','back')+button('Configuración','edit',row.id)+button('Comprobar ahora','probe',row.id,true)+'</div></header>'+
        '<nav class="cw-tabs" aria-label="Ficha del cliente">'+Object.entries(tabs).filter(([key])=>key!=='access'||window.CVStudioAccess.owner===true).map(([key,label])=>'<button type="button" data-cw="tab" data-value="'+key+'" aria-pressed="'+(key===tab)+'">'+label+'</button>').join('')+'</nav>'+
        content;
    }
    const editor = () => root.querySelector('[data-cw-editor]');
    function showEditor(title,body) {
      editor().innerHTML='<section class="cw-box cw-editor"><header class="cw-header"><h3>'+title+'</h3>'+button('Cerrar','close')+'</header>'+body+'</section>';
      editor().scrollIntoView({block:'nearest'});
    }
    function edit(row) {
      const values={...row?.client,site_url:row?.site_url};
      showEditor(row?'Configuración del cliente':'Agregar cliente','<form data-cw-form="client" data-id="'+esc(row?.id)+'" novalidate><div class="cw-fields">'+
        fields.map(def=>field(def,values,['name','site_url'].includes(def[0]))).join('')+
        '<label>Logo<input name="logoFile" type="file" accept="image/png,image/jpeg,image/webp"></label>'+
        '<label>Frecuencia<select name="frequency">'+[5,10,15,30,60].map(m=>'<option value="'+m+'"'+((row?.frequency||5)===m?' selected':'')+'>Cada '+m+' min</option>').join('')+'</select></label>'+
        field(['maintenance_from','Mantenimiento desde (Argentina)','datetime-local'],{maintenance_from:local(row?.maintenance_from)})+
        field(['maintenance_until','Mantenimiento hasta (Argentina)','datetime-local'],{maintenance_until:local(row?.maintenance_until)})+
        '<label class="cw-check"><input type="checkbox" name="enabled"'+(!row||row.enabled||row.archived_at?' checked':'')+'> Monitoreo activo</label>'+
        '<label class="cw-check"><input type="checkbox" name="check_www"'+(row?.check_www?' checked':'')+'> Autorizar también la variante con o sin WWW</label>'+
        (row?.client.logo?'<label class="cw-check"><input type="checkbox" name="remove_logo"> Quitar logo</label>':'')+
        '<label class="cw-check"><input type="checkbox" name="authorized" required> Confirmo que puedo monitorear este sitio público.</label></div>'+
        '<p>Ingresá enlaces sin parámetros ni credenciales. Podés conservar hasta cuatro sitios de clientes activos y 40 registros en total.</p>'+
        '<p class="cw-form-status" data-cw-form-status role="status" aria-live="polite"></p>'+
        '<div class="cw-actions"><button class="button primary" type="submit">'+(row?.archived_at?'Restaurar cliente':'Guardar cliente')+'</button>'+
        (row&&!row.commercial_demo&&!row.archived_at?button('Archivar','archive',row.id):'')+(row&&!row.commercial_demo?button('Eliminar cliente','delete',row.id):'')+'</div></form>');
    }
    function editItem(kind,item) {
      const [label,definitions]=entities[kind];
      const instructions=kind==='access'?'<p>Usá el identificador del elemento. Guardá las contraseñas y las observaciones con «Agregar acceso».</p>':
        kind==='document'?'<p>PDF, PNG, JPG, WebP, TXT o ZIP (máximo 10 MB por archivo y 20 archivos en total). Retirá cualquier contraseña o clave antes de subir el archivo.</p>':'';
      showEditor(label,'<form data-cw-form="item" data-kind="'+kind+'" data-id="'+esc(item?.id)+'">'+instructions+'<div class="cw-fields">'+
        field(['title','Nombre'],item?.data||{},true)+definitions.filter(([key])=>kind!=='access'||key!=='notes').map(def=>field(def,item?.data||{status:kind==='access'?'Activo':kind==='reminder'?'Pendiente':undefined},['reference','due','status'].includes(def[0]) && ['access','reminder'].includes(kind))).join('')+
        (kind==='document'&&!item?'<label>Archivo privado<input name="documentFile" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.zip" required></label>':'')+
        '</div><button class="button primary" type="submit">Guardar registro</button></form>');
    }
    const project = (kind,fields,item=null,operation='save') => db().rpc('cvstudio_web_project_item',
      {target:current,item:item?.id||null,item_kind:kind,fields,operation,expected:item?.revision||null}).then(unwrap);
    function validateClient(form) {
      const data=formData(form);
      const website=enteredUrl(data.site_url);
      const client=Object.fromEntries(fields.filter(([key])=>key!=='site_url'&&data[key]).map(([key])=>[key,data[key]]));
      const invalid=new Map();
      for(const control of form.elements){
        if(!control.name || !control.willValidate) continue;
        showFieldError(control,'');
        if(!control.validity.valid){
          const hint=control.validity.valueMissing?'Completá este campo obligatorio.':
            control.validity.typeMismatch?'Ingresá un correo electrónico válido.':control.validationMessage;
          invalid.set(control.name,hint);
        }
      }
      if(!data.name||data.name.length>120) invalid.set('name','Ingresá un nombre comercial de hasta 120 caracteres.');
      if(!publicSite(website)||/[\\]/.test(data.site_url||'')) invalid.set('site_url','Ingresá una URL pública sin credenciales, parámetros ni fragmentos.');
      else if(targets.some(t=>t.id!==form.dataset.id&&siteKey(t.site_url)===siteKey(website)))
        invalid.set('site_url','Ya hay un cliente con esa URL pública, posiblemente archivado.');
      if(!form.elements.authorized.checked) invalid.set('authorized','Confirmá que tenés autorización para monitorear este sitio.');
      if(data.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) invalid.set('email','Ingresá un correo electrónico válido.');
      if(data.admin){
        client.admin=enteredUrl(data.admin);
        if(!client.admin||client.admin.includes('@')||client.admin.length>300) invalid.set('admin','Ingresá una URL del panel válida, sin parámetros ni credenciales.');
      }
      if(data.repo){
        client.repo=enteredUrl(data.repo);
        if(!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(client.repo||'')||client.repo.length>300)
          invalid.set('repo','Ingresá la URL HTTPS del repositorio en GitHub, con propietario y nombre.');
      }
      const {maintenance_from:start,maintenance_until:end}=data;
      if(start&&!end) invalid.set('maintenance_until','Indicá cuándo termina la ventana de mantenimiento.');
      else if(!start&&end) invalid.set('maintenance_from','Indicá cuándo empieza la ventana de mantenimiento.');
      else if(start&&end&&end<=start) invalid.set('maintenance_until','El fin del mantenimiento debe ser posterior al inicio.');
      const image=form.elements.logoFile.files[0];
      if(image&&(!['image/png','image/jpeg','image/webp'].includes(image.type)||!image.size||image.size>4*1024*1024))
        invalid.set('logoFile','Elegí una imagen PNG, JPG o WebP de hasta 4 MB.');
      if(invalid.size){
        for(const [key,message] of invalid) showFieldError(form.elements[key],message);
        clientFormStatus(form,'Revisá los campos marcados. Tus datos siguen en el formulario.',true);
        form.elements[invalid.keys().next().value].focus();
        return null;
      }
      return {data,website,client,image};
    }
    async function saveClient(form,{data,website,client,image}) {
      const row=targets.find(t=>t.id===form.dataset.id);
      if (image){
        try {client.logo=await logo(image);}
        catch {
          showFieldError(form.elements.logoFile,'No pudimos preparar esta imagen. Probá con otro PNG, JPG o WebP.');
          const error=new Error('Revisá el logo. Tus datos siguen en el formulario.');
          error.field='logoFile';
          throw error;
        }
      } else if (!data.remove_logo && row?.client.logo) client.logo=row.client.logo;
      const argTime = value => value ? value+'-03:00' : null;
      const result=unwrap(await db().rpc('cvstudio_web_client_save',{target:row?.id||null,command:'save',payload:{
        site_url:website,client,authorized:data.authorized==='on',enabled:!!data.enabled,check_www:!!data.check_www,frequency:Number(data.frequency),
        maintenance_from:argTime(data.maintenance_from),maintenance_until:argTime(data.maintenance_until)
      }}));
      if(!result?.id) throw new Error('El servidor no confirmó el guardado. Actualizá el listado antes de reintentar.');
      return {queued:Boolean(result.queued),message:(row?'Cambios guardados.':'Cliente registrado correctamente.')+
        (result.queued?' Se solicitó la primera comprobación.':'')};
    }
    async function saveItem(form) {
      const kind=form.dataset.kind;
      const item=items.find(i=>i.id===form.dataset.id);
      const data=formData(form);
      const file=form.elements.documentFile?.files[0];
      let path;
      if (kind==='document') {
        if (item) data.path=item.data.path;
        else {
          const extension={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg','image/webp':'webp','text/plain':'txt',
            'application/zip':'zip','application/x-zip-compressed':'zip'}[file?.type];
          if (!extension || file.size>10485760) throw new Error('El archivo o su tamaño no son compatibles.');
          path=current+'/'+crypto.randomUUID()+'/file.'+extension;
          unwrap(await bucket().upload(path,file,{contentType:extension==='zip'?'application/zip':file.type,upsert:false}));
          data.path=path;
        }
      }
      try { await project(kind,data,item); }
      catch (error) {
        if(path) await bucket().remove([path]);
        throw error;
      }
      return 'Registro guardado.';
    }
    function saveBlob(blob,filename) {
      const href=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=href; a.download=filename; a.click();
      setTimeout(()=>URL.revokeObjectURL(href),1000);
    }
    function report(row) {
      const itemsForDelivery=items.filter(i=>['delivery','cloudflare','supabase','github','hosting','domain'].includes(i.kind));
      const frame=window.open('','_blank');
      if(!frame) throw new Error('Habilitá las ventanas emergentes para imprimir el informe.');
      frame.opener=null;
      const doc=frame.document;
      doc.title='Ficha de entrega — '+row.client.name;
      const main=doc.createElement('main');
      main.innerHTML='<h1>Ficha de entrega</h1><p>CVStudio Argentina · '+esc(row.client.name)+'</p><p>Web: '+esc(row.site_url)+'</p>'+
        itemsForDelivery.map(i=>'<section><h2>'+esc(i.kind==='delivery'?i.data.title:entities[i.kind][0])+'</h2>'+
          (i.kind==='delivery'?['services','functions','responsibilities'].map(key=>'<p>'+esc(i.data[key])+'</p>').join(''):
            '<p>'+esc([i.kind==='domain'?i.data.title:entities[i.kind][0],i.data.owner,i.data.plan].filter(Boolean).join(' · '))+'</p>')+'</section>').join('');
      doc.body.replaceChildren(main);
      frame.print();
    }
    let passwordTimer;
    function password(form) {
      const pool=[['upper','ABCDEFGHIJKLMNOPQRSTUVWXYZ'],['lower','abcdefghijklmnopqrstuvwxyz'],['number','0123456789'],['special','!#$%&()*+,-.:;<=>?@[]^_{|}~']]
        .filter(([key])=>form.elements[key].checked).map(([,alphabet])=>alphabet);
      const size=Number(form.elements.namedItem('length').value);
      if (!pool.length||!Number.isInteger(size)||size<8||size>128) throw new Error('Elegí al menos un tipo de carácter y una longitud entre 8 y 128.');
      const random = upper => {
        const array=new Uint32Array(1);
        const limit=4294967296-4294967296%upper;
        do {crypto.getRandomValues(array);} while(array[0]>=limit);
        return array[0]%upper;
      };
      const alphabet=pool.join('');
      const chars=pool.map(group=>group[random(group.length)]);
      while(chars.length<size) chars.push(alphabet[random(alphabet.length)]);
      for(let i=chars.length-1;i>0;i--) { const j=random(i+1); [chars[i],chars[j]]=[chars[j],chars[i]]; }
      clearTimeout(passwordTimer);
      form.elements.generated.value=chars.join('');
      passwordTimer=setTimeout(()=>{form.elements.generated.value='';form.elements.generated.type='password';},60000);
    }
    function generator() {
      showEditor('Generar contraseña','<form data-cw-form="password"><p>Guardá el resultado en el gestor autorizado. Generar una contraseña no cambia el acceso de ningún servicio.</p>'+
        '<div class="cw-fields"><label>Longitud<input type="number" name="length" value="24" min="8" max="128" required></label>'+
        '<label class="cw-check"><input type="checkbox" name="upper" checked> Mayúsculas</label>'+
        '<label class="cw-check"><input type="checkbox" name="lower" checked> Minúsculas</label>'+
        '<label class="cw-check"><input type="checkbox" name="number" checked> Números</label>'+
        '<label class="cw-check"><input type="checkbox" name="special" checked> Caracteres especiales</label>'+
        '<label>Resultado<input type="password" readonly name="generated" autocomplete="off"></label></div>'+
        '<div class="cw-actions"><button class="button primary" type="submit">Generar</button>'+button('Mostrar u ocultar','toggle-password')+button('Copiar contraseña','copy-password')+'</div></form>');
    }
    function say(text) {
      message=text;
      if(root.querySelector('[data-cw-message]')) root.querySelector('[data-cw-message]').textContent=text;
    }
    async function refresh(text) {
      await load();
      if (selected()) await readDetail(selected());
      message=text;
      if(root.isConnected) render();
    }
    root.addEventListener('input',event=>{
      if(event.target.matches('[data-cw-search]')) { search=event.target.value; list(); }
      if(event.target.matches('form[data-cw-form="client"] [aria-invalid="true"]')) showFieldError(event.target,'');
    });
    root.addEventListener('change',async event=>{
      const el=event.target;
      if(el.matches('[data-cw-filter],[data-cw-order],[data-cw-view]')){
        if(el.matches('[data-cw-filter]')) mask=el.value;
        if(el.matches('[data-cw-order]')) order=el.value;
        if(el.matches('[data-cw-view]')) view=el.value;
        list();
      }
      if(el.matches('[data-cw-days]') && !busy){
        busy=true;
        try {days=Number(el.value); await readDetail(selected()); render();}
        catch(error){say(error.message);}
        finally{busy=false;}
      }
    });
    root.addEventListener('submit',async event=>{
      const form=event.target;
      if(!form.dataset.cwForm) return;
      event.preventDefault();
      if(busy) return;
      const kind=form.dataset.cwForm;
      const values=kind==='client'?validateClient(form):null;
      if(kind==='client'&&!values) return;
      busy=true;
      const submit=form.querySelector('button[type=submit]');
      const label=submit.textContent;
      submit.disabled=true;
      if(kind==='client'){
        submit.textContent='Guardando…';
        submit.dataset.cwSaving='';
        form.setAttribute('aria-busy','true');
        form.querySelector('.cw-fields').inert=true;
        clientFormStatus(form,'Guardando cliente…');
      }
      try {
        if(kind==='password') password(form);
        else if(kind==='item') await refresh(await saveItem(form));
        else {
          const result=await saveClient(form,values);
          editor().replaceChildren();
          say(result.message);
          try {await refresh(result.message);}
          catch {say(result.message+' No pudimos actualizar la lista. Usá «Actualizar» para volver a consultarla.');}
          if(result.queued){refreshAttempts=0;autoRefresh();}
          root.querySelector('[data-cw="new"]')?.focus({preventScroll:true});
        }
      } catch(error){
        if(kind==='client'){
          form.querySelector('.cw-fields').inert=false;
          const field=error.code==='23505'?'site_url':error.field;
          const detail=clientError(error);
          if(field){showFieldError(form.elements[field],detail);form.elements[field].focus();}
          clientFormStatus(form,detail,true);
        }else say(error.message);
      }
      finally{
        busy=false;
        submit.disabled=false;
        if(kind==='client'){
          submit.textContent=label;
          delete submit.dataset.cwSaving;
          form.removeAttribute('aria-busy');
          form.querySelector('.cw-fields').inert=false;
        }
      }
    });
    let refreshTimer;
    let refreshAttempts=4;
    function autoRefresh() {
      clearTimeout(refreshTimer);
      refreshTimer=setTimeout(async ()=>{
        if(!root.isConnected) return;
        const overview=root.querySelector('.cw-figures');
        const canApply=()=>overview?.isConnected&&!busy&&!editor()?.childElementCount&&!document.hidden&&
          !root.querySelector('[data-cw-list]')?.contains(document.activeElement)&&
          !root.querySelector('[data-cw-sample][aria-expanded="true"]');
        if(canApply()){
          try {
            if(await load(canApply)){
              overview.innerHTML=figuresMarkup();
              list();
            }
          }
          catch { /* The last successfully loaded view remains available. */ }
        }
        if(refreshAttempts<4)refreshAttempts++;
        autoRefresh();
      },refreshAttempts<4?9000:60000);
    }
    root.addEventListener('click',async event=>{
      const control=event.target.closest('[data-cw]');
      if(!control||busy||!window.CVStudioAccess.canModule('monitoreo-clientes'))return;
      const action=control.dataset.cw, value=control.dataset.value;
      const row=targets.find(t=>t.id===value);
      const item=items.find(i=>i.id===value);
      busy=true;
      try {
        if(action==='new'||action==='edit') edit(row);
        else if(action==='close')editor().replaceChildren();
        else if(action==='tab'&&(value!=='access'||window.CVStudioAccess.owner===true)){tab=value;render();}
        else if(action==='commercial'){showDemos=value==='demos';mask='all';render();}
        else if(action==='back'){current=null;render();}
        else if(action==='open'){await readDetail(row); current=value; tab='summary'; render();}
        else if(action==='refresh')await refresh('Estado actualizado.');
        else if(action==='all'||action==='probe'){
          const count=unwrap(await db().rpc('cvstudio_web_clients_analyze',{target:value||null}));
          say(count?'Comprobaciones solicitadas: '+count+'.':'Sin sitios habilitados disponibles para una nueva comprobación.');
          if(count){refreshAttempts=0;autoRefresh();}
        } else if(action==='archive'||action==='delete'){
          if (!confirm(action==='archive'?'¿Archivar este cliente y pausar su monitoreo?':'¿Eliminar permanentemente el cliente, sus registros y el historial de monitoreo?'))return;
          unwrap(await db().rpc('cvstudio_web_client_save',{target:value,command:action,payload:{}}));
          current=null; await refresh(action==='archive'?'Cliente archivado.':'Cliente eliminado.');
        } else if(action==='item-new'||action==='item-edit') editItem(item?.kind||value,item);
        else if(action==='item-delete'){
          if(!confirm('¿Eliminar este registro de forma permanente?'))return;
          await project(item.kind,{},item,'delete');
          if(item.kind==='document') unwrap(await bucket().remove([item.data.path]));
          await refresh('Registro eliminado.');
        } else if(action==='download'){
          const file=unwrap(await bucket().download(item.data.path));
          saveBlob(file,item.data.title.replace(/[<>:"\/\\|?*]/g,'_')+'.'+item.data.path.split('.').pop());
        } else if(action==='access'){
          await project('access',{},item,'open');
          const reveal=root.querySelector('[data-cw-reveal="'+item.id+'"]');
          reveal.textContent='Usuario: '+(item.data.login||'—')+' · Referencia: '+item.data.reference;
          setTimeout(()=>{reveal.textContent='';},60000);
        } else if(action==='generator')generator();
        else if(action==='toggle-password'||action==='copy-password'){
          const output=editor().querySelector('[name=generated]');
          if(action==='toggle-password')output.type=output.type==='password'?'text':'password';
          else if(output.value){await navigator.clipboard.writeText(output.value); say('Contraseña copiada.');}
        } else if(action==='print')report(selected());
        else if(action==='csv'){
          const csvCell=value=>'"'+String(value??'').replace(/"/g,'""').replace(/^[=+@-]/,s=>"'"+s)+'"';
          const exportRows=[['Hora Argentina','En línea','Caídas','Irregulares','Disponibilidad','Respuesta promedio (ms)'],
            ...detailStats.map(s=>[time(s.bucket),s.online,s.down,s.warning,uptime(s),s.ms_count?Math.round(s.ms_sum/s.ms_count):''])];
          saveBlob(new Blob(['\ufeff',exportRows.map(row=>row.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'disponibilidad-'+selected().hostname+'.csv');
        }
      } catch(error){say(error.message);}
      finally{busy=false;}
    });
    const sampleCache=new Map();
    let sampleTimer;
    async function inspectSample(control){
      if(!control.isConnected)return;
      const chart=control.closest('[data-cw-chart]');
      const panel=chart.querySelector('[data-cw-sample-detail]');
      for(const other of root.querySelectorAll('[data-cw-sample][aria-expanded="true"]')){
        other.setAttribute('aria-expanded','false');
        const otherPanel=other.closest('[data-cw-chart]').querySelector('[data-cw-sample-detail]');
        otherPanel.hidden=true;
      }
      control.setAttribute('aria-expanded','true');
      panel.hidden=false;
      panel.textContent=control.title+' · Consultando mediciones…';
      const {cwSample,start,end,online,warning,down}=control.dataset;
      try{
        const row=targets.find(target=>target.id===cwSample);
        const key=cwSample+':'+start+':'+online+':'+warning+':'+down;
        if(!sampleCache.has(key)){
          const result=await db().from('cvstudio_web_checks').select('requested_at,finished_at,state,result')
            .eq('target_id',cwSample).eq('site_url',row.site_url).eq('state','complete')
            .gte('finished_at',new Date(Number(start)).toISOString()).lt('finished_at',new Date(Number(end)).toISOString())
            .order('finished_at',{ascending:false}).limit(400);
          const measurements=unwrap(result);
          if(sampleCache.size>=30)sampleCache.clear();
          sampleCache.set(key,measurements);
        }
        if(control.getAttribute('aria-expanded')!=='true'||!control.isConnected)return;
        const observations=sampleCache.get(key);
        panel.innerHTML='<strong>'+esc(control.title)+'</strong>'+(observations.length?
          '<ul>'+observations.map(sampleMarkup).join('')+'</ul>':
          '<p>'+((Number(online)+Number(warning)+Number(down))?'El detalle de esta franja ya no está disponible. Se conserva el resumen.':'Sin mediciones registradas en esta franja.')+'</p>');
      }catch(error){
        if(control.getAttribute('aria-expanded')==='true')panel.textContent='No se pudieron cargar las mediciones. Volvé a seleccionar el indicador.';
      }
    }
    root.addEventListener('pointerover',event=>{
      const control=event.target.closest('[data-cw-sample]');
      if(control&&event.pointerType==='mouse'){
        clearTimeout(sampleTimer);
        sampleTimer=setTimeout(()=>inspectSample(control),250);
      }
    });
    root.addEventListener('pointerout',event=>{
      if(event.target.closest('[data-cw-sample]'))clearTimeout(sampleTimer);
    });
    root.addEventListener('click',event=>{
      const control=event.target.closest('[data-cw-sample]');
      if(control){
        clearTimeout(sampleTimer);
        const wasPinned=control.dataset.pinned==='true'&&control.getAttribute('aria-expanded')==='true';
        if(wasPinned){
          control.setAttribute('aria-expanded','false');
          delete control.dataset.pinned;
          control.closest('[data-cw-chart]').querySelector('[data-cw-sample-detail]').hidden=true;
        }else{
          control.dataset.pinned='true';
          inspectSample(control);
        }
      }
    });
    root.addEventListener('keydown',event=>{
      if(event.key!=='Escape')return;
      const control=event.target.closest('[data-cw-sample]');
      if(!control)return;
      control.setAttribute('aria-expanded','false');
      delete control.dataset.pinned;
      control.closest('[data-cw-chart]').querySelector('[data-cw-sample-detail]').hidden=true;
    });
    root.innerHTML='<p role="status">Cargando clientes y monitoreo…</p>';
    autoRefresh();
    refresh('').catch(error=>{root.innerHTML='<p role="status">'+esc(error.message)+'</p>'+button('Reintentar','refresh');});
  }
})();
