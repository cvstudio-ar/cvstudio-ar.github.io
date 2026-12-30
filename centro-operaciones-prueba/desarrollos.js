(() => {
  'use strict';
  const repository='https://github.com/cvstudio-ar/cvstudio-ar.github.io';
  const actions=`${repository}/actions/workflows/cloudflare-demos.yml`;
  const exports=`${repository}/actions/workflows/exportar-desarrollo.yml`;
  const table='cvstudio_developments';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const web=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}};
  const db=()=>window.cvstudioSupabase;
  const commercial={potencial:'Potencial cliente',demo_desarrollo:'Demo en desarrollo',demo:'Demo publicada',
    aprobacion:'Pendiente de aprobación',presupuesto:'Presupuesto enviado',contratado:'Contratado',
    definitivo:'En desarrollo definitivo',activo:'Cliente activo',no_contratado:'No contratado',archivado:'Archivado'};
  const confirmed=new Set(['contratado','definitivo','activo']);
  const publication={pendiente:'Pendiente',publicado:'Publicado',retirado:'Retirado'};
  const monitorStatus={pending:'Pendiente',online:'En línea',warning:'Respuesta irregular',down:'Caída confirmada'};
  // El estado comercial y los permisos se administran por separado.
  function operational(row,data){
    if(row.archived_at||row.commercial_status==='archivado')return '';
    if(row.slug==='marae')return '🟡 Pendiente de vinculación de dominio';
    if(row.commercial_status==='demo_desarrollo')return '🔵 Demo en desarrollo';
    if(!data?.active)return '';
    const endpoints=data.endpoints;
    if(endpoints.some(e=>e.status==='down'))return '🔴 Error operativo verificado';
    if(endpoints.some(e=>e.endpoint==='admin')&&endpoints.some(e=>e.endpoint!=='admin')&&
       endpoints.every(e=>e.status==='online'&&e.tls_valid===true&&e.checked_at&&Date.parse(e.next_at)>Date.now()))return '🟢 Operativo';
    return '';
  }
  function statusNote(row,data){
    const state=operational(row,data);
    const auth=row.slug==='marae'?'<p>Autenticación personalizada · Incompatible con el verificador estándar. Bóveda sin validar.</p>':'';
    return (state?'<p><strong>'+state+'</strong></p>':'')+auth;
  }
  const endpointName=endpoint=>endpoint==='admin'?'Panel administrativo':'Web pública';
  const fields=[['name','Nombre comercial'],['slug','Identificador'],['logo_url','URL del logo'],['public_url','URL pública'],['admin_url','URL administrativa'],['repository','Repositorio'],['hosting','Hosting'],['database_name','Base de datos'],['storage_name','Almacenamiento'],['ownership','Titularidad'],['published_version','Versión publicada'],['deployment_history','Historial de despliegues','area'],['backups','Referencias de respaldos','area'],['notes','Observaciones internas','area']];
  const unwrap=result=>{if(result.error)throw Error(result.error.message);return result.data;};
  const format=date=>date?new Intl.DateTimeFormat('es-AR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date(date)):'—';
  const link=(label,url)=>web(url)?`<a class="button secondary small" href="${esc(web(url))}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`:'';
  const button=(label,action)=>`<button type="button" class="button secondary small" data-dev-action="${action}">${esc(label)}</button>`;

  function render(){return '<section data-dev-root class="panel dev-catalog"><div class="dev-toolbar"><div><h2>Desarrollos y despliegues</h2><p>Inventario privado de proyectos. Registrá referencias sin contraseñas ni tokens.</p></div><button type="button" class="button primary" data-dev-action="new">Registrar desarrollo</button></div><p data-dev-status role="status">Cargando inventario…</p><div class="dev-grid"><div><label>Buscar proyecto <input type="search" data-dev-filter></label><label class="dev-check"><input type="checkbox" data-dev-archived> Mostrar fichas archivadas</label><div data-dev-list></div></div><div data-dev-detail></div></div></section>';}

  function bind(container){
    const root=container.querySelector('[data-dev-root]');
    if(!root)return;
    const status=root.querySelector('[data-dev-status]'), list=root.querySelector('[data-dev-list]'), detail=root.querySelector('[data-dev-detail]');
    let rows=[], selected=null, filter='', archived=false;
    const show=(message,error=false)=>{status.textContent=message;status.classList.toggle('dev-error',error);};

    function updateList(){
      list.innerHTML=rows.filter(row=>(archived||!row.archived_at)&&`${row.name} ${row.slug} ${row.hosting}`.toLowerCase().includes(filter)).map(row=>
        `<button class="button secondary dev-row" type="button" data-dev-id="${row.id}" aria-pressed="${row.id===selected?.id}">${web(row.logo_url)?`<img alt="" src="${esc(web(row.logo_url))}">`:''}<span><strong>${esc(row.name)}</strong><small>${row.archived_at?'Archivado':esc(commercial[row.commercial_status])} · ${esc(publication[row.publish_status])}</small>${operational(row)?'<small>'+operational(row)+'</small>':''}</span></button>`).join('') || '<p>No hay fichas en esta vista.</p>';
    }

    async function reload(id){
      rows=unwrap(await db().from(table).select('*').order('updated_at',{ascending:false}));
      selected=rows.find(row=>row.id===id)||null;
      updateList();
      if(selected) showDetail();
    }

    function select(name,options,value){return `<select name="${name}">${Object.entries(options).map(([key,label])=>`<option value="${key}"${value===key?' selected':''}>${label}</option>`).join('')}</select>`;}

    function showDetail(){
      if(!selected){detail.innerHTML='';return;}
      const row=selected;
      const central=Boolean(row.demo_actions_run)||(web(row.repository)?.replace(/\/$/,'')===repository && row.hosting.toLowerCase().includes('cvstudio-demos'));
      const isNew=!row.id;
      const hasMonitor=Boolean(row.demo_actions_run)||row.slug==='monzon-cortinas-metalicas';
      const isClient=confirmed.has(row.commercial_status);
      const commercialOptions=Object.fromEntries(Object.entries(commercial).filter(([key])=>key!=='archivado'&&confirmed.has(key)===isClient));
      if(row.commercial_status==='archivado')commercialOptions.archivado=commercial.archivado;
      const canConvert=window.CVStudioAccess?.owner===true&&!row.archived_at&&row.commercial_status!=='archivado'&&!isClient;
      detail.innerHTML=`<form data-dev-form><h3>${isNew?'Nuevo desarrollo':esc(row.name)}</h3>${statusNote(row)}<div class="dev-fields">${fields.map(([key,label,type])=>`<label${type?' class="dev-full"':''}>${label}${type?`<textarea name="${key}" maxlength="3500">${esc(row[key])}</textarea>`:`<input name="${key}" value="${esc(row[key])}" maxlength="${key==='slug'?70:key==='name'?150:1000}" ${['slug','name'].includes(key)?'required':''} ${key==='slug'?'pattern="[a-z0-9]+(?:-[a-z0-9]+)*"':''}>`}</label>`).join('')}<label>Estado comercial${select('commercial_status',commercialOptions,row.commercial_status)}</label><label>Publicación${select('publish_status',publication,row.publish_status)}</label></div><button class="button primary" type="submit">Guardar ficha</button></form>${isNew?'':`<div class="dev-tools"><p>Creado ${format(row.created_at)} · Actualizado ${format(row.updated_at)}</p><div class="dev-actions">${canConvert?button('Convertir en cliente','convert'):''}${link('Abrir web',row.public_url)}${link('Abrir panel',row.admin_url)}${button('Copiar enlaces','copy')}${button('Instrucciones para Codex','prompt')}${button('Validar publicación','validate')}${hasMonitor?button('Monitoreo periódico','monitor'):''}${button('Descargar ficha JSON','download')}${button(row.archived_at?'Desarchivar ficha':'Archivar ficha','archive')}</div><h3>Integración de despliegue</h3>${central?`<div class="dev-actions">${link('Publicar o restaurar en GitHub',actions)}${button('Consultar GitHub Actions','runs')}${row.slug==='underground-radio'?link('Preparar archivo de proyecto en GitHub',exports):''}</div><p>Ejecutá las operaciones sensibles en GitHub con tu cuenta autorizada. La restauración cambia la versión del Worker compartido.</p>`:`<p>Publicación central no configurada para este proyecto.</p>${link('Abrir repositorio',row.repository)}`}<div data-dev-output></div></div>`}`;
    }

    async function showMonitor(row){
      const outlet=detail.querySelector('[data-dev-output]');
      if(!outlet)return;
      outlet.textContent='Consultando el monitoreo periódico…';
      const data=unwrap(await db().rpc('cvstudio_demo_monitor_status',{target:row.id}));
      if(selected?.id!==row.id||!outlet.isConnected)return;
      const tls=value=>value===true?'HTTPS verificado':value===false?'Error de certificado':'HTTPS sin confirmar';
      const results=data.endpoints.map(endpoint=>`<p><strong>${endpointName(endpoint.endpoint)}</strong> · ${esc(monitorStatus[endpoint.status])}
        · ${endpoint.http_code?`HTTP ${esc(endpoint.http_code)}`:'Sin código HTTP'} · ${tls(endpoint.tls_valid)}
        · ${endpoint.response_ms==null?'Sin medición':`${esc(endpoint.response_ms)} ms${endpoint.source==='clientes'?' (monitor de clientes)':' (incluye cola)'}`}
        <br>Última medición ${esc(format(endpoint.checked_at))} · Próxima revisión ${esc(format(endpoint.next_at))}</p>`).join('');
      const incidents=data.incidents.map(incident=>`<li>${endpointName(incident.endpoint)} · ${esc(format(incident.started_at))} ·
        ${incident.ended_at?`Restablecido ${esc(format(incident.ended_at))}`:'Incidente abierto'}</li>`).join('');
      outlet.innerHTML=`<h3>Monitoreo periódico</h3>${operational(row)?'':statusNote(row,data)}<p>${data.active?'Incluido en el monitor de CVStudio Master.':'Sin monitoreo activo en CVStudio Master.'}</p>
        ${results||'<p>Todavía no hay comprobaciones registradas.</p>'}<h4>Historial de incidencias</h4>${incidents?`<ul>${incidents}</ul>`:'<p>Sin incidencias registradas.</p>'}`;
    }

    const prompt=row=>`Desarrollá ${row.name} (${row.slug}). Aplicá AGENTS.md y el protocolo estándar de diseño de CVStudio. Revisá la titularidad y los recursos antes de publicar.\nWeb: ${web(row.public_url)||'por definir'}\nPanel: ${web(row.admin_url)||'por definir'}\nRepositorio: ${web(row.repository)||'por definir'}\nHosting: ${row.hosting||'por definir'}\nBase: ${row.database_name||'por definir'}\nArchivos: ${row.storage_name||'por definir'}\nValidá, documentá el respaldo y publicá solo en el destino aprobado.`;

    root.addEventListener('input',event=>{if(event.target.matches('[data-dev-filter]')){filter=event.target.value.trim().toLowerCase();updateList();}});
    root.addEventListener('change',event=>{if(event.target.matches('[data-dev-archived]')){archived=event.target.checked;updateList();}});
    root.addEventListener('submit',async event=>{
      if(!event.target.matches('[data-dev-form]'))return;
      event.preventDefault();
      const form=event.target, submit=form.querySelector('button[type=submit]');
      const values=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,value.trim()]));
      submit.disabled=true;
      try{
        for(const key of ['logo_url','public_url','admin_url','repository']) if(values[key]&&!web(values[key])) throw Error('Los enlaces deben ser HTTPS válidos.');
        const query=db().from(table);
        const saved=unwrap(await (selected?.id?query.update(values).eq('id',selected.id):query.insert(values)).select('id').single());
        await reload(saved.id);show('Ficha guardada.');
      }catch(error){show(error.message,true);}finally{submit.disabled=false;}
    });

    root.addEventListener('click',async event=>{
      const control=event.target.closest('button');if(!control)return;
      const {devAction,devId}=control.dataset;
      if(devId){selected=rows.find(row=>row.id===devId);updateList();showDetail();return;}
      if(devAction==='new'){selected={commercial_status:'potencial',publish_status:'pendiente'};updateList();showDetail();return;}
      if(!selected?.id||!devAction||control.disabled)return;
      const row=selected;
      control.disabled=true;
      try{
        if(devAction==='copy'||devAction==='prompt'){
          await navigator.clipboard.writeText(devAction==='prompt'?prompt(row):[web(row.public_url),web(row.admin_url)].filter(Boolean).join('\n'));
          show(devAction==='prompt'?'Instrucciones copiadas.':'Enlaces copiados.');
        }
        if(devAction==='download'){
          const url=URL.createObjectURL(new Blob([JSON.stringify(row,null,2)],{type:'application/json'}));
          const download=document.createElement('a');download.href=url;download.download=`${row.slug}.json`;download.click();setTimeout(()=>URL.revokeObjectURL(url),1000);show('Ficha exportada.');
        }
        if(devAction==='archive'){
          const restore=Boolean(row.archived_at);
          unwrap(await db().from(table).update({archived_at:restore?null:new Date().toISOString()}).eq('id',row.id).select('id').single());
          await reload(row.id);show(restore?'Ficha desarchivada.':'Ficha archivada en el inventario.');
        }
        if(devAction==='convert'){
          if(window.CVStudioAccess?.owner!==true||!confirm('¿Confirmás que '+row.name+' contrató el servicio? Se conservarán las referencias y el monitoreo.'))return;
          unwrap(await db().rpc('cvstudio_development_convert',{target:row.id}));
          await reload(row.id);show('Contratación confirmada. La ficha ya se contabiliza en Clientes.');
        }
        if(devAction==='monitor')await showMonitor(row);
        if(devAction==='validate'){
          const checks=await Promise.all([['Web',row.public_url],['Panel',row.admin_url]].map(async([label,input])=>{
            const url=web(input);
            if(!url)return `${label}: falta configurar la URL`;
            if(new URL(url).origin!==location.origin)return `${label}: abrí el enlace para verificar el dominio externo`;
            try{const response=await fetch(url,{method:'HEAD',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});return `${label}: ${response.status?`HTTP ${response.status}`:'redirección, verificar destino manualmente'}`;}catch{return `${label}: sin respuesta`;}
          }));
          show(checks.join(' · '));
        }
        if(devAction==='runs'){
          const response=await fetch('https://api.github.com/repos/cvstudio-ar/cvstudio-ar.github.io/actions/workflows/cloudflare-demos.yml/runs?branch=main&per_page=8',{signal:AbortSignal.timeout(9000)});
          if(!response.ok)throw Error(`GitHub respondió HTTP ${response.status}. Abrí el historial en GitHub.`);
          const data=await response.json();
          if(selected?.id!==row.id)return;
          detail.querySelector('[data-dev-output]').innerHTML=`<h3>Historial del Worker compartido</h3>${data.workflow_runs.map(run=>`<p>${esc(format(run.created_at))} · ${esc(run.conclusion||run.status)} · ${esc(run.head_sha.slice(0,7))} ${link('Ver ejecución',run.html_url)}</p>`).join('')||'<p>No hay ejecuciones recientes.</p>'}`;
        }
      }catch(error){show(error.message,true);}finally{control.disabled=false;}
    });

    reload().then(()=>show('')).catch(error=>show(error.message,true));
  }

  window.CVStudioDevelopments={render,bind};
})();
