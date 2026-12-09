(() => {
  'use strict';
  const esc = text => String(text ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const store = () => window.cvstudioSupabase;
  const argTime = new Intl.DateTimeFormat('es-AR',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',
    timeZone:'America/Argentina/Buenos_Aires',hourCycle:'h23'});
  const dateTime = value => value ? argTime.format(new Date(value)) : 'Pendiente';
  const status = {online:'En línea',warning:'Advertencia',down:'Caída confirmada',pending:'Pendiente',maintenance:'Mantenimiento',
    checked:'Controles realizados',partial:'Verificación parcial'};
  const probeErrors = {dns:'Sin resolución IPv4',resolver:'Consulta DNS no disponible',timeout:'Tiempo de espera agotado',
    tls:'Validación TLS fallida',network:'Conexión no disponible',address_blocked:'Dirección no autorizada',redirect_blocked:'Destino de redirección no autorizado',
    redirect_loop:'Bucle o demasiados saltos',redirect_insecure:'Redirección a HTTP',redirect_no_location:'Redirección sin cabecera Location'};
  const dnssec = {validated:'Validado por el resolvedor',unsigned:'Sin delegación firmada',suspect:'Falla de validación',unverified:'Sin confirmar'};
  const mail = {present:'Publicado',missing:'No encontrado',unverified:'Sin verificar'};
  const controlGuide = {
    redirect:['Forzado a HTTPS','Alta','Una visita por HTTP podría circular sin cifrar.','Configurar la redirección canónica en Cloudflare y comprobar las cuatro variantes.'],
    dns:['Resolución de DNS','Alta','Una resolución incompleta puede interrumpir el acceso.','Contrastar los registros A y la delegación NS con la zona autorizada.'],
    dnssec:['Delegación DNSSEC','Media','Los resolvedores carecen de una cadena de confianza comprobada para esta delegación.','Confirmar que el registrador pueda publicar el DS y comparar los valores exactos de Cloudflare.'],
    spf:['Autorización SPF','Media','Los destinatarios pueden fallar al autenticar el remitente de sobre.','Conservar un solo SPF por nombre y verificar los proveedores autorizados y el Return-Path.'],
    dmarc:['Política DMARC','Alta','El dominio carece de una política clara contra la suplantación del encabezado From.','Publicar un TXT DMARC con p=none para observar alineación antes de aplicar cuarentena o rechazo.'],
    dkim:['Clave pública DKIM','Media','El verificador necesita la clave del selector utilizado para validar la firma.','Cargar el selector publicado por el proveedor y comprobar DKIM y alineación en los encabezados de un mensaje legítimo.'],
    headers:['Cabeceras HTTP base','Media','El navegador recibe menos señales contra incrustación, interpretaciones MIME e información de referencia excesiva.','Aplicar cabeceras en el proxy, primero en rutas principales y con HSTS de duración corta.'],
    permissions:['Permissions-Policy','Media','La respuesta no declara límites explícitos para el uso de funciones del navegador.','Aplicar la política aprobada en las rutas principales y volver a verificar cámara, micrófono y demás permisos necesarios.'],
    csp:['Política de contenido CSP','Media','Una política solo de reporte permite evaluar recursos sin aplicar restricciones.','Validar las integraciones en navegador antes de pasar de solo reporte a aplicación.'],
    tls:['Validación TLS','Alta','Una negociación o un certificado inválido impide autenticar el sitio.','Verificar certificado, nombres incluidos, cadena y modalidad TLS de Cloudflare.'],
    'tls-expiry':['Vencimiento del certificado','Alta','Un certificado próximo a vencer puede interrumpir las conexiones HTTPS.','Revisar la renovación del certificado en Cloudflare y volver a comprobar ambos nombres.']
  };
  const pill = (state,label) => '<span class="wm-status wm-' + esc(state) + '">' + esc(label || status[state]) + '</span>';
  const button = (title,action,id='') => '<button type="button" class="bs-button" data-wm-action="' + action + '" data-wm-id="' + esc(id) + '">' + esc(title) + '</button>';
  const pair = (label,value) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
  const http = data => !data ? 'Pendiente' : (data.firstHttp ? 'HTTP '+data.firstHttp+(data.http&&data.firstHttp!==data.http?' → '+data.http:'') :
    data.http?'HTTP '+data.http:'Sin respuesta') + (data.error?' · '+(probeErrors[data.error]||'Error de comprobación'):'') +
    (Number.isFinite(data.ms)?' · '+data.ms+' ms':'');
  const tls = (value,probe) => value?.valid ? 'Válido · Vence ' + (value.expires?dateTime(value.expires):'Sin fecha disponible') :
    probe?.error==='tls'?'No válido':'Sin verificar';
  function card(target) {
    const web=target.last_web, security=target.last_security;
    const maintenance=target.maintenance_until && Date.parse(target.maintenance_until)>Date.now();
    const stale=target.enabled && Date.now()-Date.parse(target.next_web)>12*60000;
    const state=maintenance?'maintenance':stale?'warning':web?.state||'pending';
    return '<article class="wm-card"><header><div><h3>' + esc(target.hostname) + '</h3><p class="bs-muted">' +
      (stale?'Comprobación atrasada':target.enabled?'Monitoreo activo':'Programación pausada') + '</p></div>' + pill(state) + '</header>' +
      '<dl class="bs-details">' + pair('Sin WWW',http(web?.apex)) + pair('Con WWW',http(web?.www)) +
      pair('Última comprobación',dateTime(web?.checkedAt)) +
      pair('Próxima disponibilidad',target.enabled?dateTime(target.next_web):'Pausada') +
      pair('Seguridad',status[security?.state||'pending']) +
      pair('Próxima revisión de seguridad',target.enabled?dateTime(target.next_security):'Pausada') +
      (maintenance?pair('Mantenimiento hasta',dateTime(target.maintenance_until)):'') + '</dl>' +
      '<footer class="bs-actions">' + button('Analizar dominio','run',target.id) + button('Ver resultados','results',target.id) +
      button('Historial de verificaciones','history',target.id) + button('Configurar monitoreo','config',target.id) + '</footer></article>';
  }
  function results(target) {
    const security=target.last_security;
    if(!security)return '<p class="bs-muted">Todavía no hay una revisión de seguridad guardada.</p>';
    const redirect=(check)=>check===true?'Cadena HTTPS correcta':check===false?'Cadena HTTPS irregular':'Sin verificar';
    const list=value=>value?.length?value.join(' · '):'Sin respuesta de ese tipo';
    return '<h3>Resultados de ' + esc(target.hostname) + '</h3><p class="bs-muted">Revisión de seguridad · ' + esc(dateTime(security.checkedAt)) +
      '</p><dl class="bs-details">' + pair('SSL/TLS sin WWW',tls(security.tls,target.last_web?.apex)) + pair('SSL/TLS con WWW',tls(security.tlsWww,target.last_web?.www)) +
      pair('HTTP sin WWW',redirect(security.redirect?.apex)) + pair('HTTP con WWW',redirect(security.redirect?.www)) +
      pair('DNS A',list(security.dns?.a)) + pair('DNS AAAA',list(security.dns?.aaaa)) + pair('Servidores NS',list(security.dns?.ns)) +
      pair('Registros MX',list(security.dns?.mx)) + pair('DNSSEC',dnssec[security.dns?.dnssec]||'Sin verificar') +
      pair('SPF',security.mail?.configured ? mail[security.mail.spf] : 'Sin MX activo observado · '+(mail[security.mail?.spf]||'Sin verificar')) +
      pair('DMARC',security.mail?.configured ? mail[security.mail.dmarc] : 'Sin MX activo observado · '+(mail[security.mail?.dmarc]||'Sin verificar')) +
      pair('DKIM',security.mail?.dkim?.length ? security.mail.dkim.map(row=>row.selector+': '+mail[row.state]).join(' · ') : 'Requiere selectores del proveedor de correo') +
      (security.headers?Object.entries(security.headers).map(([key,value])=>pair(key,value?'Presente':'No observada')).join(''):pair('Cabeceras HTTP','Sin verificar')) +
      '</dl>' + browserPolicies(security.browserPolicies) + redirectChains(security.redirect?.chains) + controls(target,security);
  }
  function browserPolicies(pages) {
    if(!pages?.length)return '';
    const csp={active:'Activa',both:'Activa y en evaluación',reporting:'En evaluación · solo reporte',absent:'No observada'};
    return '<h4>Políticas del navegador por página</h4><dl class="bs-details">' + pages.map(({name,policy})=>
      pair(name+' · CSP',policy?csp[policy.csp]||'Sin verificar':'Sin verificar') +
      pair(name+' · Permissions-Policy',policy?policy.permissions.join(', ')||'No observada':'Sin verificar')).join('') + '</dl>';
  }
  function redirectChains(chains) {
    if (!chains?.length) return '';
    const states={ok:'Verificada',warning:'Irregular',pending:'Sin verificar'};
    return '<h4>Cadenas de redirección</h4><div class="wm-control-grid">' + chains.map(chain=>{
      const start=chain.hops[0]?.url;
      return '<article class="wm-card"><header><h4>' + esc(start || 'Sin respuesta') + '</h4>' +
        pill(chain.state==='ok'?'online':chain.state==='warning'?'warning':'pending',states[chain.state]) + '</header><ol>' +
        chain.hops.map(hop=>'<li>' + esc(hop.url + ' · ' + (hop.http?'HTTP '+hop.http:'Sin respuesta') +
          (hop.location?' · Location: '+hop.location:'')) + '</li>').join('') + '</ol><p>' +
        esc('URL final: '+(chain.finalUrl || 'Sin confirmar') + (chain.error?' · '+(probeErrors[chain.error]||'Comprobación incompleta'):'')) + '</p></article>';
    }).join('') + '</div>';
  }
  function controls(target,security) {
    const entries = Object.entries(security.controls || {}).filter(([code])=>Object.hasOwn(controlGuide,code));
    if (!entries.length) return '<p class="bs-muted">Volvé a ejecutar un análisis para obtener el detalle de cada control.</p>';
    const sort = {warning:0,pending:1,monitoring:2,ok:3};
    entries.sort(([,a],[,b])=>sort[a.state]-sort[b.state]);
    return '<h4>Estado y evidencia de los controles</h4><div class="wm-control-grid">' + entries.map(([code,item])=>{
      const [title,priority,risk,recommendation]=controlGuide[code];
      const state=item.state;
      const tone=state==='ok'?'online':state==='warning'?'warning':'pending';
      const label=state==='warning'?'Abierta':state==='pending'?'Pendiente de verificación':
        code==='csp'&&state==='monitoring'?'En evaluación':
        code==='csp'&&state==='ok'?'Activa':
        state==='monitoring'?'En monitoreo':item.resolvedAt?'Resuelta':'Verificada';
      return '<article class="wm-card"><header><h4>' + esc(title) + '</h4>' + pill(tone,label) + '</header><dl class="bs-details">' +
        pair('Prioridad',priority) + pair('Última comprobación',dateTime(item.checkedAt || security.checkedAt)) +
        pair('Riesgo',risk) + pair('Qué hacer',recommendation) + pair('Evidencia',item.evidence) +
        (item.resolvedAt?pair('Resolución verificada',dateTime(item.resolvedAt)):'') + '</dl><div class="bs-actions">' +
        button('Volver a verificar','recheck',target.id) + '</div></article>';
    }).join('') + '</div>';
  }
  function config(target) {
    const iso = target.maintenance_until ? new Date(Date.parse(target.maintenance_until)-3*3600000).toISOString().slice(0,16) : '';
    return '<h3>Configurar monitoreo · '+esc(target.hostname)+'</h3><form data-wm-config="' + esc(target.id) + '">' +
      '<label><span><input name="active" type="checkbox"' + (target.enabled?' checked':'') + '> Programación activa</span></label>' +
      '<div class="bs-fields"><label>Mantenimiento hasta (Argentina)<input type="datetime-local" name="maintenance" value="' + esc(iso) +
      '"></label><label>Selectores DKIM separados por comas<input name="selectors" value="' + esc(target.dkim_selectors.join(', ')) +
      '" maxlength="325"></label></div><p class="bs-muted">Disponibilidad cada 5 minutos y seguridad una vez al día. Durante el mantenimiento se silencia el aviso de caída.</p>' +
      '<button class="bs-button bs-primary">Guardar monitoreo</button></form>';
  }
  const markup = () => '<section class="bs-tools wm-panel" data-wm-panel><header class="bs-block-head"><div><h3>Monitoreo de sitios públicos</h3>' +
    '<p class="bs-muted">Disponibilidad y seguridad se verifican por separado.</p></div>' + button('Analizar todos los dominios','run') +
    '</header><p data-wm-message role="status" class="bs-muted">Consultando monitoreo…</p><div data-wm-cards></div><section data-wm-detail></section></section>';
  const unwrap = result => {if(result.error)throw Error('No se pudo completar la operación de monitoreo.');return result.data;};
  async function load(panel) {
    const targets=unwrap(await store().from('cvstudio_web_targets').select('*').is('site_url',null).order('hostname'));
    if(panel.isConnected)panel.querySelector('[data-wm-cards]').innerHTML=targets.map(card).join('') ||
      '<p class="bs-muted">Todavía no hay dominios autorizados para el motor. Los registros de inventario siguen disponibles abajo.</p>';
    return targets;
  }
  const note=(panel,message)=>{if(panel.isConnected)panel.querySelector('[data-wm-message]').textContent=message;};
  async function populate(root) {
    const panel=root.querySelector('[data-wm-panel]');
    if(!panel)return;
    try {await load(panel);note(panel,'Horarios de Argentina');}
    catch(error){note(panel,error.message);}
  }
  function bind(root, refreshAlerts) {
    root.addEventListener('click',async event=>{
      const hit=event.target.closest('[data-wm-action]');
      if(!hit || hit.disabled)return;
      const panel=hit.closest('[data-wm-panel]'), id=hit.dataset.wmId, action=hit.dataset.wmAction;
      const detail=panel.querySelector('[data-wm-detail]');
      hit.disabled=true;
      try {
        if(action==='history'){
          const entries=unwrap(await store().from('cvstudio_web_checks').select('requested_at,finished_at,security,scheduled,state,result')
            .eq('target_id',id).order('requested_at',{ascending:false}).limit(30));
          detail.innerHTML='<h3>Historial de verificaciones</h3>' + (entries.length?entries.map(row=>
            '<article class="bs-row"><strong>'+esc(dateTime(row.finished_at||row.requested_at))+'</strong><span>'+
            esc([row.scheduled?'Programada':'Manual',row.security?'Web y seguridad':'Disponibilidad',
              row.result?.web?status[row.result.web.state]:row.state==='failed'?'Ejecución fallida':'En proceso'].join(' · '))+
            '</span><span>'+esc(row.result?http(row.result.web.apex):'')+'</span></article>').join(''):
            '<p class="bs-muted">Todavía no hay verificaciones.</p>');
          detail.scrollIntoView({block:'nearest'});
        } else if(action==='results'||action==='config'){
          const target=unwrap(await store().from('cvstudio_web_targets').select('*').eq('id',id).single());
          detail.innerHTML=action==='config'?config(target):results(target);
          detail.scrollIntoView({block:'nearest'});
        } else if((action==='run'||action==='recheck')&&!panel.dataset.running){
          panel.dataset.running='1';
          try {
            const started=new Date(Date.now()-2000).toISOString();
            const args={target:id||null};
            let queued=unwrap(await store().rpc('cvstudio_web_analyze',args));
            if(!queued){
              note(panel,'No se inició la comprobación. Reintentando…');
              await new Promise(done=>setTimeout(done,4000));
              if(!panel.isConnected)return;
              queued=unwrap(await store().rpc('cvstudio_web_analyze',args));
            }
            if(!queued){
              const targets=await load(panel);
              const target=targets.find(row=>row.id===id);
              if(action==='recheck'&&target&&panel.isConnected)detail.innerHTML=results(target);
              await refreshAlerts();
              note(panel,'No se inició una nueva comprobación. Se muestran los últimos resultados guardados.');
              return;
            }
            note(panel,'Comprobaciones en curso…');
            for(let attempt=0;attempt<36&&panel.isConnected;attempt++){
              await new Promise(done=>setTimeout(done,3000));
              if(!panel.isConnected)break;
              let query=store().from('cvstudio_web_checks').select('state').is('site_url',null).gte('requested_at',started).eq('scheduled',false);
              if(id)query=query.eq('target_id',id);
              const rows=unwrap(await query);
              if(rows.length<queued||rows.some(row=>['queued','running'].includes(row.state)))continue;
              await load(panel);
              await refreshAlerts();
              if (action==='recheck' && panel.isConnected) {
                const target=unwrap(await store().from('cvstudio_web_targets').select('*').eq('id',id).single());
                detail.innerHTML=results(target);
              }
              note(panel,rows.some(row=>row.state==='failed')?'Alguna verificación no pudo completarse.':'Verificación guardada.');
              return;
            }
            note(panel,'La verificación sigue en el servidor. Su resultado aparecerá en Historial de verificaciones.');
          } finally {delete panel.dataset.running;}
        }
      } catch(error){note(panel,error.message);}
      finally{hit.disabled=false;}
    });
    root.addEventListener('submit',async event=>{
      const form=event.target.closest('[data-wm-config]');
      if(!form)return;
      event.preventDefault();
      const panel=form.closest('[data-wm-panel]'), control=form.querySelector('button');
      const fields=new FormData(form);
      const selectors=[...new Set(String(fields.get('selectors')).split(',').map(value=>value.trim()).filter(Boolean))];
      if(selectors.length>5||selectors.some(value=>!/^[A-Za-z0-9_-]{1,63}$/.test(value))){
        note(panel,'Ingresá hasta cinco selectores DKIM válidos.');return;
      }
      control.disabled=true;
      try {
        const until=fields.get('maintenance');
        unwrap(await store().rpc('cvstudio_web_config',{target:form.dataset.wmConfig,active:fields.has('active'),
          until_at:until?until+'-03:00':null,selectors}));
        await load(panel);
        form.parentElement.innerHTML='';
        note(panel,'Configuración guardada.');
      } catch(error){note(panel,error.message);control.disabled=false;}
    });
  }
  window.CVStudioWebMonitor={markup,populate,bind};
})();
