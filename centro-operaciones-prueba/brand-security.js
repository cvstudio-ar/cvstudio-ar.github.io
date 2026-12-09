(() => {
  'use strict';
  const model = window.CVStudioBrandSecurityModel;
  const bucketName = 'cvstudio-marca-privada';
  const allowedMime = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain'];
  const labels = { dashboard: 'Resumen', ...Object.fromEntries(Object.entries(model.sections).filter(([id]) => id !== 'settings').map(([id, value]) => [id, value[0]])), reports: 'Informes de seguridad', history: 'Historial' };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
  const closed = status => ['Resuelta', 'Descartada'].includes(status);
  const official = 'https://portaltramites.inpi.gob.ar/MarcasConsultas/Busqueda';
  const sources = {
    'Expediente INPI': official,
    'Boletín de Marcas': 'https://portaltramites.inpi.gob.ar/Boletines/Index',
    'Notificaciones INPI': 'https://portaltramites.inpi.gob.ar/Home/NotificacionesMarcas'
  };
  const reviewOutcomes = {pending:'Pendiente de confirmar',unavailable:'Sin datos verificables',error:'Error informado',unchanged:'Sin cambios en los datos confirmados',changed:'Cambios confirmados por Dirección'};
  const reviewErrors = ['Portal inaccesible','El portal requiere verificación o acceso','El expediente no apareció','La fuente devolvió un error','Otro problema de acceso'];
  const reviewLabels = Object.fromEntries(model.inpiFields);
  const boilerplate = {
    Acceso: 'Solicito acceso a los datos personales vinculados conmigo que obren en sus registros, incluida la finalidad del tratamiento y el origen o destinatarios cuando corresponda (artículo 14 de la Ley 25.326).',
    Rectificación: 'Solicito rectificar o actualizar los siguientes datos personales inexactos o incompletos, de acuerdo con el artículo 16 de la Ley 25.326: [detalle y corrección solicitada].',
    Supresión: 'Solicito la supresión de los siguientes datos personales, en cuanto resulte aplicable conforme al artículo 16 de la Ley 25.326: [detalle y fundamento].',
    'Cese de comunicaciones': 'Solicito dejar de recibir comunicaciones de publicidad directa y que se me retire o bloquee en las listas correspondientes (artículo 27 de la Ley 25.326).'
  };
  let records = [];
  let history = [];
  let reviews = [];
  const draftKey = 'cvstudio-brand-inpi-draft-v2';
  const emptyDraft = () => ({ source:'Expediente INPI', fields:{}, ambiguous:[], absent:[], unparsed:[], format:'', outcome:'observed', error:'', manual:false, reviewId:null });
  let inpiDraft = emptyDraft();
  let activeReview = null;
  let inpiRaw = '';
  let inpiRich = null;
  function keepDraft() {
    try { sessionStorage.setItem(draftKey, JSON.stringify(inpiDraft)); } catch {}
  }
  function clearDraft() {
    inpiDraft = emptyDraft();
    activeReview = null;
    inpiRaw = '';
    inpiRich = null;
    try { sessionStorage.removeItem(draftKey); } catch {}
  }
  let tab = 'dashboard';
  let sequence = 0;
  let available = false;
  let relatedClasses = [];
  let authorized = false;

  const db = () => window.cvstudioSupabase;
  const allowed = () => window.CVStudioAccess?.canModule('seguridad-marca') === true;
  const parseClasses = text => [...new Set(String(text || '').split(',').map(value => value.trim()).filter(value => /^(?:[1-9]|[1-3][0-9]|4[0-5])$/.test(value)))];
  function unwrap(result) {
    if (result.error) {
      if (result.error.code === '23505') throw new Error('Ya existe una alerta con ese nombre.');
      throw new Error('La operación no se pudo completar. Revisá el acceso y el estado del servicio.');
    }
    return result.data;
  }
  async function load() {
    const version = ++sequence;
    if (!allowed()) throw new Error('Acceso restringido.');
    if (!unwrap(await db().rpc('cvstudio_brand_access'))) throw new Error('La sesión ya no está autorizada para el módulo.');
    const [nextRecords, nextHistory, nextReviews] = await Promise.all([
      db().from('cvstudio_brand_records').select('*').order('updated_at', { ascending: false }).limit(1000),
      db().from('cvstudio_brand_log').select('action,record_id,kind,created_at').order('created_at', { ascending: false }).limit(150),
      db().from('cvstudio_brand_inpi_reviews').select('id,started_at,completed_at,source,outcome,changes,error_type,observed').order('started_at', { ascending:false }).limit(100)
    ]);
    if (version !== sequence || !allowed()) return;
    records = unwrap(nextRecords);
    history = unwrap(nextHistory);
    reviews = unwrap(nextReviews);
    relatedClasses = parseClasses(records.find(row => row.kind === 'settings')?.data.classes);
    available = true;
    window.dispatchEvent(new Event('cvstudio:brand-alerts'));
  }
  const group = kind => records.filter(row => row.kind === kind);
  const openAlerts = () => group('alert').filter(row => !closed(row.data.status));
  const due = () => group('deadline').filter(row => model.reminderLevel(row.data) !== null);
  const count = () => allowed() && available ? openAlerts().length + due().length : 0;
  const find = id => records.find(row => row.id === id);
  const formatDay = date => date ? date.split('-').reverse().join('/') : 'Sin verificar';
  const timestamp = value => new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(value));
  const pill = (label, tone = '') => '<span class="bs-pill ' + tone + '">' + esc(label) + '</span>';
  const button = (label, attr, value = '') => '<button type="button" class="bs-button" data-' + attr + '="' + esc(value) + '">' + esc(label) + '</button>';

  async function save(kind, raw, existing, attachment) {
    const data = model.validate(kind, raw);
    const id = existing?.id || crypto.randomUUID();
    if (attachment) {
      const path = id + '/original';
      unwrap(await db().storage.from(bucketName).upload(path, attachment.file, { contentType: attachment.mime }));
      try {
        unwrap(await db().from('cvstudio_brand_records').insert({ id, kind, data, file: attachment.meta }));
      } catch (error) {
        await db().storage.from(bucketName).remove([path]);
        throw error;
      }
      return;
    }
    if (existing) {
      const matches = unwrap(await db().from('cvstudio_brand_records').update({ data }).eq('id', id).eq('updated_at', existing.updated_at).select('id'));
      if (!matches.length) throw new Error('El registro cambió en otra sesión. Actualizá la vista antes de volver a guardar.');
    } else unwrap(await db().from('cvstudio_brand_records').insert({ id, kind, data }));
  }
  async function event(action, id = null) {
    unwrap(await db().rpc('cvstudio_brand_event', { event_action: action, item_id: id }));
  }
  async function digest(blob) {
    const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  }
  async function attachment(file) {
    if (!file || !file.size || file.size > 10 * 1024 * 1024 || !allowedMime.includes(file.type)) {
      throw new Error('Elegí un PDF, PNG, JPEG, WebP o TXT de hasta 10 MB.');
    }
    return { file, mime: file.type, meta: { name: model.safeFilename(file.name), size: file.size, mime: file.type, sha256: await digest(file) } };
  }
  async function getFile(row, mode) {
    const blob = unwrap(await db().storage.from(bucketName).download(row.id + '/original'));
    if (await digest(blob) !== row.file.sha256) throw new Error('La huella SHA-256 no coincide con el registro.');
    await event(mode, row.id);
    return new Blob([blob], { type: row.file.mime });
  }

  function field([key, label, type, required], data) {
    const value = data[key] || '';
    const name = ' name="' + key + '"' + (required ? ' required' : '');
    if (type === 'reminders') return '<fieldset class="bs-checks"><legend>' + label + '</legend>' + model.reminders.map(days => '<label><input type="checkbox" name="reminders" value="' + days + '"' + ((data.reminders || model.reminders).includes(days) ? ' checked' : '') + '> ' + days + ' días</label>').join('') + '</fieldset>';
    const input = Array.isArray(type)
      ? '<select' + name + '><option value="">Seleccionar</option>' + type.map(choice => '<option' + (choice === value ? ' selected' : '') + '>' + esc(choice) + '</option>').join('') + '</select>'
      : type === 'textarea' ? '<textarea' + name + ' maxlength="6000" rows="3">' + esc(value) + '</textarea>'
      : '<input' + name + ' type="' + (type || 'text') + '" maxlength="240" value="' + esc(value) + '">';
    return '<label>' + label + input + '</label>';
  }
  function editor(kind, row) {
    const data = row?.data || { status: kind === 'brand' ? '' : 'Pendiente', title: kind === 'brand' ? 'CVSTUDIO ARGENTINA' : '', class: kind === 'brand' ? '42' : '', office: kind === 'brand' ? 'Instituto Nacional de la Propiedad Industrial' : '', type: kind === 'brand' ? 'Denominativa' : '' };
    return '<form data-bs-form="' + kind + '" data-id="' + esc(row?.id) + '" class="bs-editor"><h3>' + (row ? 'Editar registro' : kind === 'brand' ? 'Completar ficha privada' : 'Nuevo registro') + '</h3><div class="bs-fields">' +
      model.sections[kind][1].map(schema => field(schema, data)).join('') +
      (kind === 'document' && !row ? '<label>Archivo<input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt" required></label>' : '') +
      '</div><div class="bs-actions">' + (kind === 'privacy' ? button('Insertar modelo editable', 'bs-letter') : '') +
      '<button class="bs-button bs-primary">Guardar</button>' + button('Cancelar', 'bs-cancel') + '</div><p class="bs-error" data-bs-form-error role="alert"></p></form>';
  }
  function rowSummary(row) {
    const data = row.data;
    const score = row.kind === 'watch' ? model.assess(data.title, data.class, relatedClasses) : null;
    const level = row.kind === 'deadline' ? model.reminderLevel(data) : null;
    const detail = [
      data.type, data.class ? 'Clase ' + data.class : '', data.date ? formatDay(data.date) : '',
      row.kind === 'watch' && data.published ? 'Publicación ' + formatDay(data.published) : '',
      row.kind === 'document' ? 'Cargado ' + timestamp(row.created_at) : '', data.tags, data.source
    ].filter(Boolean);
    const tone = v => v === 'Crítico' || v === 'vencida' ? 'critical' : v === 'Alto' || v === 'Advertencia' ? 'warning' : v === 'Verificado' || v === 'Resuelta' ? 'verified' : '';
    return '<article class="bs-row"><div><strong>' + esc(data.title) + '</strong><div class="bs-muted">' + esc(detail.join(' · ')) + '</div>' +
      (row.file ? '<div class="bs-hash">SHA-256 ' + esc(row.file.sha256) + '</div>' : '') +
      (score ? '<div class="bs-muted">Similitud textual ' + score.text + '% · fonética ' + score.sound + '%</div>' : '') +
      '</div><div class="bs-actions">' + (data.status ? pill(data.status, tone(data.status)) : '') +
      (data.risk || score ? pill(data.risk || score.risk, tone(data.risk || score.risk)) : '') +
      (level !== null ? pill(typeof level === 'number' ? 'Aviso de ' + level + ' días' : level, tone(level)) : '') +
      button('Editar', 'bs-edit', row.id) + (row.file ? button('Vista previa', 'bs-preview', row.id) + button('Descargar', 'bs-download', row.id) : '') +
      (row.kind === 'privacy' && data.letter ? button('Exportar borrador', 'bs-print-item', row.id) : '') + '</div></article>';
  }
  function summary() {
    const brand = group('brand')[0]?.data;
    const movements = group('movement').sort((a,b) => b.data.date.localeCompare(a.data.date) || b.created_at.localeCompare(a.created_at));
    const verified = movements.find(row => row.data.type === 'Consulta exitosa');
    const checked = reviews.filter(row => ['changed','unchanged'].includes(row.outcome)).sort((a,b) => b.completed_at.localeCompare(a.completed_at))[0];
    const cards = [
      ['Estado de la marca', brand?.status || 'Sin verificar', 'brand', brand?.source || 'Pendiente de confirmación'],
      ['Última consulta confirmada', checked ? timestamp(checked.completed_at) : verified ? formatDay(verified.data.date) : 'Sin verificar', 'movement', checked?.source || verified?.data.source || 'Consultas asistidas'],
      ['Alertas abiertas', openAlerts().length, 'alert', 'Pendientes y en revisión'],
      ['Próximas obligaciones', due().length, 'deadline', 'Avisos activos y vencidas'],
      ['Coincidencias registradas', group('watch').length, 'watch', 'Análisis preliminar'],
      ['Incidentes abiertos', group('incident').filter(row => !closed(row.data.status)).length, 'incident', 'Identidad digital'],
      ['Protección de dominios', group('infrastructure').filter(row => row.data.type === 'Dominio').length || 'Sin verificar', 'infrastructure', 'Consultá la evidencia de cada dominio'],
      ['Seguridad de cuentas', group('infrastructure').filter(row => row.data.type !== 'Dominio').length || 'Sin verificar', 'infrastructure', 'Consultá la evidencia de cada cuenta'],
      ['Documentos en la bóveda', group('document').length, 'document', 'Almacenamiento privado'],
      ['Gestiones de privacidad', group('privacy').filter(row => !closed(row.data.status)).length, 'privacy', 'Pendientes y en revisión']
    ];
    return '<div class="bs-cards">' + cards.map(([label,value,id,hint]) => '<button class="bs-card" data-bs-tab="' + id + '"><small>' + esc(label) + '</small><strong>' + esc(value) + '</strong><span>' + esc(hint) + '</span></button>').join('') +
      '</div><h3>Movimientos recientes</h3>' + (movements.slice(0, 4).map(rowSummary).join('') || '<p class="bs-muted">Todavía no hay movimientos registrados.</p>');
  }
  function previousInpi(key) {
    const confirmed = reviews.filter(row => row.completed_at && ['changed','unchanged'].includes(row.outcome))
      .sort((a,b) => b.completed_at.localeCompare(a.completed_at));
    for (const row of confirmed) {
      const value = row.observed?.[key] ?? row.changes?.[key]?.after;
      if (value != null) return value;
    }
    return group('brand')[0]?.data[key] ?? '';
  }
  function inpiExtraction() {
    const extracted = Object.entries(inpiDraft.fields);
    const comparison = extracted.length ? '<div class="bs-inpi-results"><h4>Datos extraídos o ingresados para confirmar</h4>' +
      extracted.map(([key,value]) => {
        const prior = String(previousInpi(key)).trim();
        const comparable = text => key === 'title' ? text.toLocaleLowerCase('es-AR') : text;
        const changed = comparable(prior) !== comparable(value);
        return '<div class="bs-inpi-result"><strong>' + esc(reviewLabels[key]) + '</strong><span>' + esc(value) +
          '</span><span class="bs-muted">' + esc(changed ? 'Anterior: ' + (prior || 'Sin verificar') : 'Sin cambios') +
          '</span>' + (changed ? pill('Novedad') : '') + '</div>';
      }).join('') + '</div>' : '';
    const findings = [
      ['absent','Sin registros en la fuente'],
      ['unparsed','Sin información interpretable en la copia'],
      ['ambiguous','Requieren revisión manual']
    ].map(([category,label]) => {
      const keys = inpiDraft[category];
      return keys.length ? '<p class="bs-notice"><strong>' + esc(label) + '</strong> · ' +
        esc(keys.map(key => reviewLabels[key]).join(', ')) + '</p>' : '';
    }).join('');
    const format = inpiDraft.format ? '<p class="bs-muted">' + esc(inpiDraft.format) + '</p>' : '';
    return format + comparison + findings;
  }
  function tracking() {
    const brand = group('brand')[0]?.data;
    return '<div class="bs-inpi-layout"><section class="bs-tools bs-inpi-main"><header class="bs-block-head"><div><h3>Seguimiento del INPI</h3>' +
      '<p class="bs-muted">Importá el expediente, revisá los datos extraídos y confirmalos en un paso.</p></div>' +
      (brand?.act ? '<p class="bs-meta">Acta <strong>' + esc(brand.act) + '</strong> · Clase ' + esc(brand.class) + '</p>' : '') + '</header>' +
      '<form data-bs-inpi-finish><div class="bs-actions bs-toolbar"><label>Fuente<select name="inpiSource" data-bs-inpi-source>' +
      Object.keys(sources).map(source => '<option' + (source === inpiDraft.source ? ' selected' : '') + '>' + esc(source) + '</option>').join('') +
      '</select></label>' + button('Consultar ahora', 'bs-inpi-start') + button('Actualizar bitácora', 'bs-inpi-refresh') + '</div>' +
      '<div class="bs-inpi-import"><label>Contenido del expediente<textarea data-bs-inpi-excerpt rows="5" maxlength="250000" placeholder="Pegá el texto completo copiado del portal">' + esc(inpiRaw) +
      '</textarea></label><div class="bs-actions">' + button('Extraer del texto', 'bs-inpi-extract') +
      '<label class="bs-file-picker">Importar HTML, PDF o TXT<input data-bs-inpi-file type="file" accept=".html,.htm,.pdf,.txt,text/html,application/pdf,text/plain"></label></div>' +
      '<p class="bs-muted">El texto se procesa en este navegador. Al guardar se envían únicamente los campos confirmados. Los PDF necesitan texto seleccionable.</p></div>' +
      '<div data-bs-inpi-results>' + inpiExtraction() + '</div><details class="bs-inpi-manual"' + (inpiDraft.manual ? ' open' : '') + '><summary>Editar o completar campos</summary><div class="bs-fields">' +
      model.inpiFields.map(schema => field(schema, inpiDraft.fields)).join('') + '</div></details>' +
      '<div class="bs-actions bs-inpi-save"><label>Resultado<select name="outcome">' +
      Object.entries({observed:'Datos observados en la fuente',unavailable:'Sin datos verificables',error:'Error de consulta'}).map(([id,label]) => '<option value="' + id + '"' + (inpiDraft.outcome === id ? ' selected' : '') + '>' + label + '</option>').join('') +
      '</select></label><label data-bs-inpi-error' + (inpiDraft.outcome === 'error' ? '' : ' hidden') + '>Motivo del error<select name="error"><option value="">Seleccionar</option>' +
      reviewErrors.map(reason => '<option' + (reason === inpiDraft.error ? ' selected' : '') + '>' + esc(reason) + '</option>').join('') + '</select></label>' +
      '<button class="bs-button bs-primary">Confirmar y guardar</button></div><p data-bs-form-error role="alert" class="bs-error"></p></form></section>' +
      '<section class="bs-tools bs-inpi-history"><header class="bs-block-head"><h3>Bitácora de consultas</h3></header><div data-bs-inpi-history>' + inpiHistory() + '</div></section></div>';
  }
  function inpiHistory() {
    return reviews.map(row => '<article class="bs-row"><div><strong>' + esc(reviewOutcomes[row.outcome]) + '</strong><div class="bs-muted">' +
      esc(row.source + ' · ' + timestamp(row.started_at) + (row.completed_at ? ' · Confirmada ' + timestamp(row.completed_at) : '')) + '</div>' +
      (row.error_type ? '<p>' + esc(row.error_type) + '</p>' : '') +
      Object.entries(row.changes || {}).map(([key,values]) => '<p>' + esc((reviewLabels[key] || key) + ' · ' + (values.before || 'Sin verificar') + ' → ' + values.after) + '</p>').join('') +
      '</div>' + (row.outcome === 'pending' && row.id !== activeReview ? button('Retomar', 'bs-inpi-resume', row.id) : '') + '</article>').join('') ||
      '<p class="bs-muted">Todavía no hay consultas asistidas registradas.</p>';
  }
  function section() {
    if (tab === 'dashboard') return summary();
    if (tab === 'reports') {
      const kinds = ['dashboard','brand','movement','watch','privacy','infrastructure','incident','deadline','document','audit'];
      const volume = kinds.filter(id => id !== 'dashboard').map(id => [labels[id], group(id).length]);
      const max = Math.max(1, ...volume.map(([, count]) => count));
      return '<p class="bs-muted">Los informes reflejan los registros privados existentes al momento de la exportación.</p><div class="bs-actions">' +
        kinds.map(id => button(labels[id], 'bs-report', id)).join('') + '</div><h3>Registros por apartado</h3><ul class="bs-volume">' +
        volume.map(([label,count]) => '<li><span>' + esc(label) + '</span><meter min="0" max="' + max + '" value="' + count +
        '" aria-label="' + esc(label) + '"></meter><strong>' + count + '</strong></li>').join('') + '</ul>';
    }
    if (tab === 'history') return '<p class="bs-muted">Actividad reciente. El registro de auditoría es de solo lectura.</p>' +
      (history.map(row => '<div class="bs-row"><strong>' + esc(row.action) + '</strong><span>' + esc(labels[row.kind] || '') + '</span><time>' + esc(timestamp(row.created_at)) + '</time></div>').join('') || '<p>Sin actividad registrada.</p>');
    const entries = group(tab);
    if (tab === 'brand') {
      const row = entries[0];
      return '<div class="bs-actions"><a class="bs-button" href="' + official + '" target="_blank" rel="noreferrer noopener">Abrir buscador oficial del INPI ↗</a>' +
        button(row ? 'Editar ficha' : 'Completar ficha', row ? 'bs-edit' : 'bs-add', row?.id || tab) + '</div>' +
        (row ? '<dl class="bs-details">' + model.sections.brand[1].map(([key, label, type]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(type === 'date' ? formatDay(row.data[key]) : row.data[key] || 'Sin verificar') + '</dd></div>').join('') + '</dl>' : '<p class="bs-muted">La ficha todavía no fue cargada por Dirección.</p>') +
        (row?.data.published && !row.data.oppositionEnd ? '<p class="bs-notice">Referencia de 30 días corridos desde publicación: ' + formatDay(model.oppositionEstimate(row.data.published)) + '. Confirmá el vencimiento en el expediente antes de agendarlo.</p>' : '');
    }
    const additional = {
      movement: tracking(),
      deadline: '<p class="bs-muted">Los avisos se basan en las fechas verificadas registradas. Se muestran al abrir el Centro.</p>',
      alert: '<p class="bs-muted">Campana del Centro disponible. Correo y push sin configurar.</p>' + due().map(rowSummary).join(''),
      document: '<p class="bs-muted">Documentos privados de hasta 10 MB. Buscá por título, categoría o etiqueta.</p>',
      watch: '<p class="bs-muted">Clasificación orientativa. Consultá el <a href="https://portaltramites.inpi.gob.ar/Boletines/Index" target="_blank" rel="noreferrer noopener">Boletín de Marcas</a> y registrá o importá las denominaciones seleccionadas.</p><label>Otras clases relacionadas <input data-bs-classes placeholder="Ej. 35, 41" value="' + esc(relatedClasses.join(', ')) + '"></label><details class="bs-tools"><summary>Importar filas separadas por punto y coma</summary><form data-bs-import><label>Denominación;Clase;Fuente<textarea name="rows" rows="4" maxlength="12000" required></textarea></label><button class="bs-button">Importar</button></form></details>',
      infrastructure: '<p class="bs-muted">Inventario y evidencias manuales. Los controles sin evidencia se mantienen pendientes.</p>',
      audit: '<p class="bs-muted">Revisá texto o código de tus propios recursos. El contenido se procesa localmente en esta pestaña y el informe solo guarda categorías y recuentos.</p><form data-bs-scan class="bs-tools"><label>URL propia<input name="url" type="url" placeholder="https://cvstudio.com.ar/" required></label><label>Código o texto público<textarea name="source" rows="4" maxlength="500000" required></textarea></label><button class="bs-button">Revisar y registrar</button></form>',
      privacy: '<p class="bs-muted">Prepará borradores editables con los modelos de acceso, rectificación, supresión o cese de comunicaciones. <a href="https://www.argentina.gob.ar/aaip/datospersonales/derechos" target="_blank" rel="noreferrer noopener">Derechos y modelos de la AAIP</a>.</p>'
    }[tab] || '';
    return additional + '<div class="bs-actions bs-toolbar"><label>Buscar<input type="search" data-bs-filter></label>' + button('Nuevo registro', 'bs-add', tab) + '</div><div data-bs-list>' +
      (entries.map(rowSummary).join('') || '<p class="bs-muted">Todavía no hay registros en este apartado.</p>') + '</div>';
  }
  function printPage(title, lines, popup) {
    const doc = popup.document;
    doc.title = title;
    const theme = doc.createElement('style');
    theme.textContent = 'body{max-width:760px;margin:35px auto;padding:18px;font:15px/1.6 system-ui;color:#15263d}h1{color:#133d82}pre{white-space:pre-wrap;font:inherit}hr{border:0;border-top:1px solid #526990}';
    const head = doc.createElement('strong');
    head.textContent = 'CVStudio Argentina · Seguridad y Protección de Marca';
    const h1 = doc.createElement('h1');
    h1.textContent = title;
    const report = doc.createElement('pre');
    report.textContent = lines;
    doc.head.append(theme);
    doc.body.append(head, h1, report);
    popup.focus();
    popup.print();
  }
  function report(kind) {
    if (kind === 'dashboard') return [
      'Resumen emitido ' + timestamp(new Date()),
      'Estado oficial: ' + (group('brand')[0]?.data.status || 'Sin verificar'),
      'Alertas abiertas: ' + openAlerts().length, 'Obligaciones con aviso activo: ' + due().length,
      'Documentos registrados: ' + group('document').length, 'Coincidencias orientativas: ' + group('watch').length,
      'Incidentes abiertos: ' + group('incident').filter(row => !closed(row.data.status)).length
    ].join('\n');
    return group(kind).map(row => model.sections[kind][1].map(([key,label]) => label + ': ' + (row.data[key] || 'Sin informar')).join('\n')).join('\n\n') || 'Sin registros.';
  }
  function render() {
    return '<section class="bs-workspace" data-bs-root aria-label="Seguridad y Protección de Marca"><p role="status">Verificando el acceso privado…</p></section>';
  }
  function bind(main) {
    const root = main.querySelector('[data-bs-root]');
    if (!root || !allowed()) return;
    function draw(message = '') {
      if (!root.isConnected || !allowed()) return;
      root.innerHTML = '<nav class="bs-tabs" aria-label="Apartados de protección">' + Object.entries(labels).map(([id, label]) => '<button data-bs-tab="' + id + '"' + (tab === id ? ' aria-current="page"' : '') + '>' + esc(label) + '</button>').join('') +
        '</nav><section class="bs-content"><header class="bs-heading"><h2>' + esc(labels[tab]) + '</h2>' +
        (!['history','reports'].includes(tab) ? button('Imprimir / guardar PDF', 'bs-print') : '') + '</header><p data-bs-message role="status">' + esc(message) + '</p><div data-bs-editor></div>' + section() + '</section>';
    }
    const note = message => { const target = root.querySelector('[data-bs-message]'); if (target) target.textContent = message; };
    function openEditor(kind, row) {
      root.querySelector('[data-bs-editor]').innerHTML = editor(kind, row);
      root.querySelector('[data-bs-editor] input')?.focus();
    }
    async function selectReview(source) {
      const current = reviews.find(row => row.id === activeReview && row.source === source);
      if (current || (activeReview && inpiDraft.source === source)) return activeReview;
      const review = unwrap(await db().rpc('cvstudio_brand_inpi_review', {source_name:source}));
      activeReview = review.id;
      inpiDraft.reviewId = activeReview;
      keepDraft();
      return activeReview;
    }
    function refreshTracking() {
      const list = root.querySelector('[data-bs-inpi-history]');
      if (list) list.innerHTML = inpiHistory();
      const result = root.querySelector('[data-bs-inpi-results]');
      if (result) result.innerHTML = inpiExtraction();
    }
    function applyExtraction(form, text, html = '') {
      if (text.length > 250000) throw new Error('El contenido supera el límite de 250.000 caracteres.');
      const act = group('brand')[0]?.data.act;
      const fromHtml = html && model.parseInpiHtml(html, act);
      if (!fromHtml && !text.trim()) throw new Error('No se reconoció la estructura del expediente en este HTML. Pegá la página completa del INPI.');
      const result = fromHtml || model.parseInpiExcerpt(text, act);
      if (!Object.keys(result.fields).some(key=>key !== 'act') && !result.ambiguous.length && !result.absent?.length) {
        throw new Error('No se encontraron datos administrativos. Copiá también los paneles desplegados del expediente.');
      }
      inpiDraft.ambiguous = result.ambiguous;
      inpiDraft.absent = result.absent || [];
      inpiDraft.unparsed = result.unparsed || [];
      inpiDraft.format = fromHtml ? 'Origen de los datos · HTML del expediente' : 'Origen de los datos · Texto del expediente';
      for (const key of inpiDraft.absent) {
        delete inpiDraft.fields[key];
        form.elements[key].value = '';
      }
      for (const [key,value] of Object.entries(result.fields)) {
        const existing = inpiDraft.fields[key];
        if (existing && existing !== value) {
          if (!inpiDraft.ambiguous.includes(key)) inpiDraft.ambiguous.push(key);
          continue;
        }
        inpiDraft.fields[key] = value;
        form.elements[key].value = value;
      }
      inpiRaw = '';
      inpiRich = null;
      form.querySelector('[data-bs-inpi-excerpt]').value = '';
      form.querySelector('[data-bs-form-error]').textContent = '';
      keepDraft();
      refreshTracking();
    }
    root.addEventListener('click', async ev => {
      const hit = ev.target.closest('button');
      if (!hit || !allowed()) return;
      const d = hit.dataset;
      if ('bsInpiStart' in d) {
        const source = inpiDraft.source;
        const url = sources[source];
        if (!url || hit.disabled) return;
        window.open(url, '_blank', 'noopener,noreferrer');
        hit.disabled = true;
        try {
          await selectReview(source);
          await load();
          refreshTracking();
          note('Consulta abierta. Importá el contenido o confirmá el resultado cuando termines.');
        } catch (error) { note(error.message); }
        finally { hit.disabled = false; }
        return;
      }
      if ('bsInpiRefresh' in d) {
        hit.disabled = true;
        try { await load(); refreshTracking(); note('Bitácora actualizada.'); }
        catch (error) { note(error.message); }
        finally { hit.disabled = false; }
        return;
      }
      if (d.bsInpiResume) {
        const row = reviews.find(item => item.id === d.bsInpiResume && item.outcome === 'pending');
        if (!row) return;
        activeReview = row.id;
        inpiDraft.reviewId = row.id;
        inpiDraft.source = row.source;
        root.querySelector('[data-bs-inpi-source]').value = row.source;
        keepDraft();
        refreshTracking();
        return;
      }
      if ('bsInpiExtract' in d) {
        const form = hit.form, feedback = form.querySelector('[data-bs-form-error]');
        try {
          const text = form.querySelector('[data-bs-inpi-excerpt]').value;
          applyExtraction(form, text, inpiRich?.text === text ? inpiRich.html : '');
        } catch (error) { feedback.textContent = error.message; }
        return;
      }
      const fileId = d.bsPreview || d.bsDownload;
      if (d.bsTab) { tab = d.bsTab; draw(); return; }
      if (d.bsAdd) { openEditor(d.bsAdd); return; }
      if (d.bsEdit) {
        const row = find(d.bsEdit);
        if (row) openEditor(row.kind, row);
        return;
      }
      if ('bsCancel' in d) { root.querySelector('[data-bs-editor]').textContent = ''; return; }
      if ('bsLetter' in d) {
        const form = hit.form;
        const text = boilerplate[form.elements.type.value];
        if (!text) { form.querySelector('[data-bs-form-error]').textContent = 'Seleccioná acceso, rectificación, supresión o cese de comunicaciones.'; return; }
        if (form.elements.letter.value && !window.confirm('¿Reemplazar el borrador actual?')) return;
        form.elements.letter.value = 'A la atención de ' + (form.elements.title.value || '[responsable de la base]') + ':\n\n' + text + '\n\nSolicito acuse de recibo y respuesta a [medio de contacto].\n\n[Nombre, lugar y fecha]';
        form.elements.letter.focus();
        return;
      }
      if (fileId) {
        const row = find(fileId);
        if (!row?.file) return;
        const popup = d.bsPreview && row.file.mime === 'application/pdf' ? window.open('', '_blank', 'popup') : null;
        if (d.bsPreview && row.file.mime === 'application/pdf' && !popup) {
          note('Habilitá la ventana para ver el PDF.');
          return;
        }
        if (popup) popup.opener = null;
        try {
          const blob = await getFile(row, d.bsPreview ? 'Vista previa de documento' : 'Descarga de documento');
          if (popup && await blob.slice(0, 5).text() !== '%PDF-') throw new Error('El archivo no tiene una cabecera PDF válida.');
          const url = URL.createObjectURL(blob);
          if (popup) {
            popup.location.replace(url);
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          } else if (d.bsPreview) {
            const host = root.querySelector('[data-bs-editor]');
            const textFile = row.file.mime === 'text/plain';
            host.innerHTML = '<section class="bs-editor"><h3>' + esc(row.data.title) + '</h3>' +
              (textFile ? '<pre class="bs-file-text"></pre>' : '<img class="bs-file-image" alt="Vista previa privada del documento">') +
              button('Cerrar vista previa', 'bs-cancel') + '</section>';
            if (textFile) host.querySelector('pre').textContent = await blob.slice(0, 256000).text();
            else host.querySelector('img').src = url;
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          } else {
            const link = document.createElement('a');
            link.href = url;
            link.download = row.file.name;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 15000);
          }
          note('Integridad del archivo verificada.');
        } catch (error) { popup?.close(); note(error.message); }
        return;
      }
      if ('bsPrint' in d || d.bsPrintItem || d.bsReport) {
        const popup = window.open('', '_blank', 'popup');
        if (!popup) { note('Habilitá la ventana de impresión para continuar.'); return; }
        popup.opener = null;
        try {
          const row = d.bsPrintItem ? find(d.bsPrintItem) : null;
          await event('Exportación de informe', row?.id || null);
          const kind = d.bsReport || tab;
          printPage(row ? 'Borrador de privacidad' : labels[kind], row ? row.data.letter : report(kind), popup);
        } catch (error) { popup.close(); note(error.message); }
      }
    });
    root.addEventListener('change', async ev => {
      const target = ev.target;
      if (target.matches('[data-bs-inpi-file]') && target.files[0]) {
        const file = target.files[0];
        const form = target.form;
        const feedback = form.querySelector('[data-bs-form-error]');
        target.disabled = true;
        note('Leyendo el documento en este navegador…');
        try {
          const { inpiDocumentText } = await import('./brand-inpi-document.mjs?v=20261209-portapapeles');
          const content = await inpiDocumentText(file);
          if (!form.isConnected || !allowed()) return;
          if (/\.html?$/i.test(file.name)) applyExtraction(form, '', content);
          else applyExtraction(form, content);
          note('Documento procesado. Revisá los datos antes de confirmar.');
        } catch (error) { if (form.isConnected) { feedback.textContent = error.message; note(''); } }
        finally { target.disabled = false; target.value = ''; }
        return;
      }
      if (target.matches('[data-bs-inpi-source]')) {
        inpiDraft.source = target.value;
        activeReview = inpiDraft.reviewId = null;
        keepDraft();
        refreshTracking();
      }
      if (target.form?.matches('[data-bs-inpi-finish]') && ['outcome','error'].includes(target.name)) {
        inpiDraft[target.name] = target.value;
        target.form.querySelector('[data-bs-inpi-error]').hidden = inpiDraft.outcome !== 'error';
        keepDraft();
      }
      if (ev.target.matches('[data-bs-classes]')) {
        const classes = parseClasses(ev.target.value);
        if (classes.length !== new Set(ev.target.value.split(',').map(value => value.trim()).filter(Boolean)).size) {
          note('Ingresá clases del 1 al 45 separadas por comas.');
          return;
        }
        try {
          await save('settings', { title: 'Clases relacionadas', classes: classes.join(', ') }, group('settings')[0]);
          await load();
          draw('Clases relacionadas guardadas.');
        } catch (error) { note(error.message); }
      }
    });
    root.addEventListener('paste', ev => {
      const target = ev.target;
      if (!target.matches('[data-bs-inpi-excerpt]')) return;
      inpiRich = null;
      if (target.selectionStart !== 0 || target.selectionEnd !== target.value.length) return;
      const text = ev.clipboardData?.getData('text/plain').replace(/\r\n?/g,'\n');
      const html = ev.clipboardData?.getData('text/html');
      if (text && html && html.length <= 2000000) inpiRich = {text,html};
    });
    root.addEventListener('input', ev => {
      const target = ev.target;
      if (target.matches('[data-bs-inpi-excerpt]')) {
        inpiRaw = target.value;
        if (inpiRich?.text !== target.value) inpiRich = null;
        return;
      }
      if (target.form?.matches('[data-bs-inpi-finish]') && Object.hasOwn(reviewLabels,target.name)) {
        if (target.value) inpiDraft.fields[target.name] = target.value;
        else delete inpiDraft.fields[target.name];
        for (const category of ['absent','unparsed','ambiguous']) {
          inpiDraft[category] = inpiDraft[category].filter(key => key !== target.name);
        }
        inpiDraft.manual = true;
        keepDraft();
        refreshTracking();
        return;
      }
      if (!ev.target.matches('[data-bs-filter]')) return;
      const query = ev.target.value.toLocaleLowerCase('es-AR').trim();
      root.querySelectorAll('[data-bs-list] .bs-row').forEach(row => { row.hidden = !row.textContent.toLocaleLowerCase('es-AR').includes(query); });
    });
    root.addEventListener('submit', async ev => {
      const form = ev.target;
      if (!form.matches('[data-bs-form], [data-bs-scan], [data-bs-import], [data-bs-inpi-finish]')) return;
      ev.preventDefault();
      if (!allowed() || form.dataset.busy) return;
      form.dataset.busy = '1';
      const controls = [...form.querySelectorAll('button')];
      controls.forEach(control => { control.disabled = true; });
      try {
        const fields = new FormData(form);
        let message = 'Registro guardado.';
        if (form.hasAttribute('data-bs-inpi-finish')) {
          const outcome = fields.get('outcome');
          const observed = Object.fromEntries(model.inpiFields.map(([key]) => [key, String(fields.get(key) || '').trim()])
            .filter(([key,value]) => value && !inpiDraft.ambiguous.includes(key) &&
              (!['notices','observations'].includes(key) || !model.inpiPlaceholder(value))));
          if (outcome === 'observed' && !Object.keys(observed).length) throw new Error('Importá o completá al menos un campo verificable.');
          if (outcome === 'error' && !fields.get('error')) throw new Error('Seleccioná el motivo del error.');
          const reviewId = await selectReview(inpiDraft.source);
          const review = unwrap(await db().rpc('cvstudio_brand_inpi_review', {
            review_id:reviewId, outcome_name:outcome, observations:outcome==='observed'?observed:{}, error_name:outcome==='error'?fields.get('error'):null
          }));
          clearDraft();
          message = reviewOutcomes[review.outcome];
        } else if (form.hasAttribute('data-bs-scan')) {
          const url = new URL(fields.get('url'));
          if (url.origin !== 'https://cvstudio.com.ar' || url.username || url.password) throw new Error('La revisión se limita a https://cvstudio.com.ar.');
          const findings = model.reviewSource(fields.get('source'));
          const notes = findings.map(row => row.label + ' (' + row.count + ')').join('\n') || 'Sin coincidencias con los patrones revisados.';
          await save('audit', { title: url.hostname, source: url.origin, date: model.today(), notes });
          message = notes;
        } else if (form.hasAttribute('data-bs-import')) {
          const entries = fields.get('rows').split(/\r?\n/).filter(line => line.trim()).map(line => {
            const columns = line.split(';').map(value => value.trim());
            if (columns.length !== 3 || !/^(?:[1-9]|[1-3][0-9]|4[0-5])$/.test(columns[1])) throw new Error('Usá denominación;clase;fuente, una fila por registro.');
            return model.validate('watch', { title: columns[0], class: columns[1], source: columns[2] });
          });
          if (!entries.length || entries.length > 50) throw new Error('Importá entre 1 y 50 filas por vez.');
          const key = data => [data.title.toLowerCase(), data.class, data.source.toLowerCase()].join('|');
          const known = new Set(group('watch').map(row => key(row.data)));
          let added = 0;
          for (const item of entries) {
            if (known.has(key(item))) continue;
            await save('watch', item);
            known.add(key(item));
            added++;
          }
          message = added + ' coincidencias importadas.';
        } else {
          const kind = form.dataset.bsForm;
          const raw = Object.fromEntries(fields);
          if (kind === 'deadline') raw.reminders = fields.getAll('reminders').map(Number);
          const file = kind === 'document' && !form.dataset.id ? await attachment(fields.get('file')) : null;
          await save(kind, raw, find(form.dataset.id), file);
        }
        await load();
        draw(message);
      } catch (error) {
        const host = form.querySelector('[data-bs-form-error]');
        if (host) host.textContent = error.message;
        else note(error.message);
      } finally {
        delete form.dataset.busy;
        controls.forEach(control => { control.disabled = false; });
      }
    });
    root.addEventListener('cvstudio:brand-tab', ev => { tab = ev.detail; draw(); });
    load().then(async () => {
      await event('Ingreso al módulo');
      draw();
    }).catch(error => { if (root.isConnected) root.textContent = error.message; });
  }
  function openAlertsTab() {
    tab = 'alert';
    const root = document.querySelector('[data-bs-root]');
    if (root) root.dispatchEvent(new CustomEvent('cvstudio:brand-tab', {detail:tab}));
    else window.openModule('seguridad-marca');
  }
  window.CVStudioBrandSecurity = { render, bind, count, openAlertsTab, hasAccess: () => authorized };
  document.addEventListener('cvstudio:access-ready', async () => {
    if (!window.CVStudioAccess?.owner || !db()) return;
    db().auth.onAuthStateChange(event => {
      if (event !== 'SIGNED_OUT') return;
      authorized = false;
      records = [];
      history = [];
      reviews = [];
      clearDraft();
      available = false;
      sequence++;
    });
    try {
      authorized = unwrap(await db().rpc('cvstudio_brand_access')) === true;
      if (authorized) {
        try {
          const saved = JSON.parse(sessionStorage.getItem(draftKey) || 'null');
          if (saved) {
            inpiDraft = {...emptyDraft(),...saved};
            for (const key of ['notices','observations']) {
              if (inpiDraft.fields[key] && model.inpiPlaceholder(inpiDraft.fields[key])) delete inpiDraft.fields[key];
            }
            activeReview = inpiDraft.reviewId;
          }
        } catch {}
      }
      document.dispatchEvent(new Event('cvstudio:brand-access'));
      if (authorized && location.hash !== '#seguridad-marca') load().catch(() => {});
    } catch {
      authorized = false;
    }
  });
})();
