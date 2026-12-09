(() => {
  'use strict';
  const statuses = ['Pendiente', 'En revisión', 'Resuelta', 'Descartada'];
  const risks = ['Bajo', 'Medio', 'Alto', 'Crítico'];
  const reminders = [90, 60, 30, 15, 7, 1];
  const inpiFields = [
    ['act','Número de acta'], ['title','Denominación de la marca'], ['class','Clase'], ['type','Tipo de marca'],
    ['filed','Fecha de presentación','date'], ['location','Ubicación actual del expediente'],
    ['status','Estado del expediente'], ['examination','Examen de fondo'], ['published','Fecha de publicación','date'],
    ['bulletin','Boletín'], ['oppositionStart','Inicio de oposiciones','date'], ['oppositionEnd','Vencimiento de oposiciones','date'],
    ['oppositions','Oposiciones'], ['observations','Observaciones'], ['administrativeMovements','Movimientos administrativos'],
    ['notices','Vistas y notificaciones'],
    ['resolution','Número de resolución'], ['granted','Fecha de concesión','date'],
    ['registration','Número de registro'], ['expires','Vencimiento del registro','date']
  ];
  const sections = {
    brand: ['Ficha de marca', [
      ['title', 'Denominación', 'text', true], ['office', 'Organismo'], ['act', 'Número de acta'],
      ['class', 'Clase'], ['type', 'Tipo de marca'], ['filed', 'Fecha de presentación', 'date'],
      ['ownership', 'Titularidad solicitada (%)'], ['fee', 'Arancel abonado (ARS)'],
      ['status', 'Estado oficial confirmado'], ['source', 'Fuente de verificación'],
      ['published', 'Fecha de publicación verificada', 'date'], ['bulletin', 'Boletín'],
      ['oppositionStart', 'Inicio de oposiciones', 'date'], ['oppositionEnd', 'Vencimiento confirmado de oposiciones', 'date'],
      ['resolution', 'Número de resolución'], ['granted', 'Concesión', 'date'], ['registration', 'Número de registro definitivo'],
      ['expires', 'Vencimiento', 'date'], ['declaration', 'Declaración jurada de uso', 'date'], ['renewal', 'Renovación', 'date'],
      ['notes', 'Observaciones y notificaciones', 'textarea'],
      ...inpiFields.filter(([key]) => ['examination','oppositions','observations','administrativeMovements','location','notices'].includes(key))
    ]],
    movement: ['Expediente', [
      ['title', 'Movimiento o consulta', 'text', true], ['date', 'Fecha oficial o de consulta', 'date', true],
      ['type', 'Tipo', ['Consulta exitosa', 'Publicación', 'Notificación', 'Observación', 'Oposición', 'Concesión', 'Otro movimiento', 'Error de consulta'], true],
      ['source', 'Fuente consultada', 'text', true], ['notes', 'Resultado, cambios o error', 'textarea']
    ]],
    deadline: ['Calendario', [
      ['title', 'Obligación', 'text', true], ['type', 'Tipo', ['Oposición', 'Respuesta a observación', 'Vencimiento administrativo', 'Declaración de uso', 'Renovación de marca', 'Renovación de dominio', 'Otra obligación'], true],
      ['date', 'Fecha oficial o verificada', 'date', true], ['source', 'Referencia que confirma la fecha', 'text', true],
      ['reminders', 'Avisos', 'reminders'], ['status', 'Estado', statuses], ['notes', 'Observaciones', 'textarea']
    ]],
    alert: ['Alertas', [
      ['title', 'Alerta', 'text', true], ['risk', 'Nivel', risks], ['status', 'Estado', [...statuses, 'Revisada']],
      ['notes', 'Detalle', 'textarea']
    ]],
    document: ['Bóveda documental', [
      ['title', 'Nombre del documento', 'text', true],
      ['type', 'Categoría', ['Expediente INPI', 'Resolución o título', 'Comprobante', 'Contrato', 'Dominio', 'Comunicación', 'Evidencia', 'Privacidad', 'Institucional'], true],
      ['tags', 'Etiquetas'], ['notes', 'Descripción', 'textarea']
    ]],
    privacy: ['Privacidad y Datos Personales', [
      ['title', 'Empresa u organismo', 'text', true],
      ['type', 'Gestión', ['Acceso', 'Rectificación', 'Supresión', 'Cese de comunicaciones', 'Correo no solicitado', 'Exposición de datos', 'Reclamo ante organismo'], true],
      ['date', 'Fecha', 'date'], ['source', 'Fuente identificada'], ['status', 'Estado', statuses],
      ['notes', 'Información expuesta y acciones', 'textarea'], ['response', 'Respuesta recibida', 'textarea'],
      ['letter', 'Borrador editable', 'textarea']
    ]],
    watch: ['Vigilancia marcaria', [
      ['title', 'Denominación solicitada', 'text', true], ['class', 'Clase'], ['source', 'Boletín o fuente', 'text', true],
      ['filed', 'Presentación', 'date'], ['published', 'Publicación', 'date'],
      ['date', 'Vencimiento de oposición verificado', 'date'], ['notes', 'Servicios y relación comercial', 'textarea']
    ]],
    incident: ['Identidad digital e incidentes', [
      ['title', 'Nombre comercial involucrado', 'text', true], ['date', 'Detección', 'date'],
      ['type', 'Tipo', ['Dominio similar', 'Suplantación en redes', 'Uso de logo', 'Imitación de web', 'Publicación comercial', 'Otro incidente'], true],
      ['url', 'URL observada', 'url'], ['risk', 'Riesgo', risks], ['status', 'Estado', statuses],
      ['resolved', 'Fecha de resolución', 'date'], ['source', 'Referencia a evidencia en la bóveda'],
      ['notes', 'Descripción, acciones y comunicaciones', 'textarea']
    ]],
    defense: ['Defensa de marca', [
      ['title','Denominación o identificación del conflicto','text',true],
      ['type','Tipo de conflicto',['Oposición marcaria','Uso de denominación','Uso de logo','Identidad digital','Dominio','Otro'],true],
      ['status','Estado',['Pendiente','En revisión','En seguimiento','Resuelta','Descartada'],true],
      ['act','Acta de la contraparte'], ['class','Clase de la contraparte'], ['published','Fecha oficial de publicación','date'],
      ['source','Fuente de la publicación'],
      ['date','Vencimiento confirmado en el expediente','date'],
      ['url','URL de la evidencia o del uso observado','url'],
      ['notes','Servicios de la contraparte o descripción del conflicto','textarea'],
      ['assessment','Evaluación y próximos pasos','textarea']
    ]],
    defenseEvent: ['Actuaciones de defensa', [
      ['title','Referencia','text',true], ['date','Fecha','date',true],
      ['type','Tipo de actuación',['Arancel','Actuación','Respuesta','Resolución','Fundamentos de oposición','Comunicación','Solicitud de retirada','Intimación'],true],
      ['amount','Importe y moneda'], ['notes','Detalle o borrador editable','textarea',true]
    ]],
    infrastructure: ['Dominios y plataformas', [
      ['title', 'Dominio, servicio o cuenta', 'text', true],
      ['type', 'Tipo', ['Dominio', 'Hosting', 'Cloudflare', 'Repositorio', 'Base de datos', 'Correo', 'Despliegue', 'Autenticación', 'Red social', 'Publicidad'], true],
      ['date', 'Verificación', 'date'], ['status', 'Estado', ['Pendiente', 'Verificado', 'Advertencia', 'Crítico', 'No disponible']],
      ['source', 'Evidencia'], ['notes', 'Controles de HTTPS/TLS, DNS, SPF/DKIM/DMARC, DNSSEC, respaldos, MFA, permisos y sesiones', 'textarea']
    ]],
    audit: ['Auditoría de privacidad', [
      ['title', 'Recurso propio revisado', 'text', true], ['source', 'Origen o referencia'], ['date', 'Fecha', 'date'],
      ['notes', 'Hallazgos enmascarados', 'textarea']
    ]],
    settings: ['Configuración de vigilancia', [
      ['title', 'Configuración', 'text', true], ['classes', 'Clases relacionadas'],
      ['variants', 'Variantes ortográficas', 'textarea'], ['phonetic', 'Comparación fonética', ['Activa','Desactivada']],
      ['ourServices','Servicios propios de referencia','textarea']
    ]]
  };
  const safeFilename = name => String(name).split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f]/g, '').slice(0, 160) || 'documento';
  const day = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());

  const inpiCaption = text => text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim()
    .replace(/\s+/g,' ').replace(/[:\s]+$/,'');
  const inpiEmpty = text => /^no se encontraron registros\.?$/i.test(text.trim());
  const inpiPlaceholder = text => /^(?:contestacion|fec notif|fec venc|presentacion|oponente|agente|fecha|tipo|numero|observacion|otro|extras|ninguno|sin registros)$/.test(inpiCaption(text)) || inpiEmpty(text);
  const inpiCaptions = new Set([
      'datos generales','titularidad','gestion del tramite','reglamento de uso','prioridades','publicacion','oposiciones',
      'vistas y notificaciones','resolucion','dictamenes de recursos y nulidad y caducidad administrativa','renuncias',
      'ubicacion del expediente','llamados de atencion','reservas por acta','transferencia','cambio de rubro',
      'pedidos de reconsideracion','demandas','caducidades / nulidades','observaciones','inpi web institucional','contacto'
  ]);
  function textInpiSections(lines) {
    const blocks = new Map();
    let active;
    for (const line of lines) {
      const caption = inpiCaption(line);
      if (inpiCaptions.has(caption) && !(caption === 'observaciones' && active === blocks.get('pedidos de reconsideracion') && !active.lines.some(inpiEmpty))) {
        active = { lines:[], tables:[] };
        blocks.set(caption, active);
      } else if (active) active.lines.push(line);
    }
    for (const block of blocks.values()) block.empty = block.lines.some(inpiEmpty);
    return blocks;
  }

  // Chromium can concatenate the breadcrumb directly after the number when copying a selection.
  const inpiActHeadings = text => [...text.matchAll(/^resultado de acta[ \t]+(\d+)(?=\D|$)/gim)].map(match => match[1]);
  function verifyInpiAct(ids, expected) {
    if (!expected || ids.length !== 1 || ids[0] !== String(expected)) {
      throw new Error('El contenido debe incluir únicamente el expediente de esta acta.');
    }
  }
  function parseInpiHtml(html, act) {
    // A template keeps pasted HTML inert and detached. Its nodes are only read, never rendered.
    const template = document.createElement('template');
    template.innerHTML = html;
    const clean = text => text?.replace(/\s+/g,' ').trim() || '';
    const headings = [...template.content.querySelectorAll('.panel-heading')];
    if (!headings.some(heading => inpiCaption(heading.textContent) === 'datos generales')) return null;
    verifyInpiAct(inpiActHeadings([...template.content.querySelectorAll('h1,h2')].map(node=>clean(node.textContent)).join('\n')),act);
    const blocks = new Map();
    for (const heading of headings) {
      const caption = inpiCaption(heading.textContent);
      if (!inpiCaptions.has(caption)) continue;
      const body = heading.nextElementSibling;
      if (!body?.classList.contains('panel-collapse')) continue;
      const owns = node => node.closest('.panel-collapse') === body;
      const tables = [];
      let empty = inpiEmpty(clean(body.textContent));
      for (const grid of [...body.querySelectorAll('table')].filter(owns)) {
        const header = [...grid.querySelectorAll('thead tr')].find(row=>row.closest('table')===grid);
        if (!header) continue;
        const keys = [...header.cells].map(cell=>inpiCaption(cell.textContent));
        const rows = [];
        for (const row of grid.querySelectorAll('tbody tr')) {
          if (row.closest('table') !== grid) continue;
          const cells = [...row.cells];
          if (cells.length === 1 && inpiEmpty(clean(cells[0].textContent))) { empty = true; continue; }
          if (cells.length !== keys.length || cells.some(cell=>cell.tagName !== 'TD' || cell.colSpan !== 1)) continue;
          rows.push(Object.fromEntries(keys.map((key,index)=>[key,clean(cells[index].textContent)])));
        }
        tables.push({keys,rows});
      }
      const lines = [...body.querySelectorAll('label')].filter(node=>owns(node) && !node.closest('table')).map(node=>clean(node.textContent));
      blocks.set(caption,{lines,tables,empty:empty && tables.every(table=>!table.rows.length)});
    }
    if (!blocks.get('datos generales')?.lines.length) return null;
    return parseInpiPortal(blocks,act);
  }

  function parseInpiPortal(blocks, act) {
    const norm = inpiCaption;
    const safe = value => value && value.length <= 240 && !/^[-.\s]+$/.test(value) && !inpiPlaceholder(value) &&
      !/\b(?:dni|cuit|cuil|domicili?o|apellido|titular|correo)\b|@|\b\d{2}-?\d{8}-?\d\b/i.test(value);
    function date(value) {
      const local = value?.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/);
      const candidate = local ? [local[3],local[2].padStart(2,'0'),local[1].padStart(2,'0')].join('-') : value?.split(/[ T]/)[0];
      return day(candidate || '') ? candidate : '';
    }
    const fields = {act:String(act)};
    const absent = new Set(), unparsed = new Set(), ambiguous = new Set();
    function add(key,value) {
      if (!safe(value) || ambiguous.has(key)) return;
      if (fields[key] && fields[key] !== value) { delete fields[key]; ambiguous.add(key); }
      else fields[key] = value;
    }
    function pairs(block) {
      return block.lines.flatMap(line => line.split(/\t+/)).flatMap(line => {
        const pair = line.match(/^([^:]{2,55}):\s*(.+)$/);
        return pair ? [[norm(pair[1]), pair[2].trim()]] : [];
      });
    }
    function value(block, ...labels) {
      return pairs(block).filter(([label]) => labels.includes(label)).map(([,text]) => text);
    }
    function table(block, headings) {
      if (block.tables.length) return block.tables.filter(grid=>headings.every(key=>grid.keys.includes(key))).flatMap(grid=>grid.rows);
      const cells = block.lines.flatMap(line => line.split('\t').map(cell=>cell.trim()));
      const start = cells.findIndex((_,index) => headings.every((label,offset)=>norm(cells[index+offset] || '')===label));
      if (start < 0) return [];
      const data = cells.slice(start + headings.length);
      if (data.length % headings.length) return [];
      const rows = [];
      for (let i=0; i<data.length; i+=headings.length) {
        rows.push(Object.fromEntries(headings.map((label,offset)=>[label,data[i+offset]])));
      }
      return rows;
    }
    function section(caption, keys, read) {
      const block = blocks.get(caption);
      if (block?.empty) { keys.forEach(key => absent.add(key)); return; }
      const hasContent = block && (block.lines.length || block.tables.some(grid=>grid.rows.length));
      if (hasContent) read(block);
      for (const key of keys) {
        if (!fields[key] && !ambiguous.has(key)) (hasContent && key !== 'location' ? ambiguous : unparsed).add(key);
      }
    }
    section('datos generales',['title','type','filed'],block=>{
      value(block,'denominacion','marca').forEach(text=>add('title',text));
      value(block,'tipo de marca').filter(text=>/denominativa|mixta|figurativa|tridimensional|sonora|colectiva|certificacion/i.test(norm(text))).forEach(text=>add('type',text));
      value(block,'presentacion','fecha de presentacion','fecha de ingreso').forEach(text=>add('filed',date(text)));
      value(block,'estado','estado del expediente').filter(text=>/^(?:en tramite|examen de (?:forma|fondo)|concedida|denegada|rechazada|publicada|abandonada|vencida)$/i.test(norm(text))).forEach(text=>add('status',text));
      value(block,'examen de fondo').filter(text=>/^(?:pendiente|en curso|aprobado|observado|finalizado)$/i.test(norm(text))).forEach(text=>add('examination',text));
    });
    section('titularidad',['class'],block=>{
      value(block,'clase').filter(text=>/^(?:[1-9]|[1-3]\d|4[0-5])$/.test(text)).forEach(text=>add('class',text));
    });
    section('ubicacion del expediente',['location'],block=>{
      value(block,'ubicacion actual').filter(text=>/^\d{4}-\d{2}-\d{2}\s+(?:sector|departamento|direcci[oó]n|mesa|archivo|[aá]rea)\b/i.test(text)).forEach(text=>add('location',text));
    });
    section('gestion del tramite',['administrativeMovements'],block=>{
      const movements=value(block,'movimiento','gestion','actuacion').filter(text=>/^(?:pase|ingreso|publicacion|examen(?: de forma| de fondo)?|notificacion|resolucion)(?:\s*[·-]\s*\d{1,2}\/\d{1,2}\/\d{4})?$/i.test(norm(text)));
      if (movements.length) add('administrativeMovements', [...new Set(movements)].join(' · '));
    });
    const numbered = text => /^\d[\d./-]{0,30}$/.test(text);
    section('publicacion',['published','bulletin'],block=>{
      const rows = table(block,['fecha','numero','tipo']).filter(row=>date(row.fecha) && numbered(row.numero));
      [...value(block,'fecha','fecha de publicacion'),...rows.map(row=>row.fecha)].forEach(text=>add('published',date(text)));
      [...value(block,'numero','numero de boletin','boletin'),...rows.map(row=>row.numero)].filter(numbered).forEach(text=>add('bulletin',text));
    });
    section('oposiciones',['oppositions','oppositionStart','oppositionEnd'],block=>{
      const rows = table(block,['oponente','presentacion','fec notif','fec venc','numero','agente','caracter','fec levan','extras'])
        .filter(row=>date(row.presentacion) && numbered(row.numero));
      const ids=[...value(block,'numero','nro de oposicion','numero de oposicion'),...rows.map(row=>row.numero)].filter(numbered);
      if (ids.length) add('oppositions', 'N.º ' + [...new Set(ids)].join(', '));
      value(block,'inicio de oposiciones').forEach(text=>add('oppositionStart',date(text)));
      value(block,'vencimiento de oposiciones').forEach(text=>add('oppositionEnd',date(text)));
    });
    section('vistas y notificaciones',['notices'],block=>{
      const rows = table(block,['contestacion','fecha','fec notif','tipo','extras']).filter(row=>date(row.fecha));
      const dates=[...value(block,'fec notif','fecha de notificacion'),...rows.map(row=>row['fec notif'])].map(date).filter(Boolean);
      if (dates.length) add('notices','Notificación: ' + [...new Set(dates)].join(', '));
    });
    section('resolucion',['resolution','granted','registration','expires'],block=>{
      const types=value(block,'tipo','tipo de resolucion').filter(text=>/^(?:concedida|denegada|rechazada)$/i.test(text));
      types.forEach(text=>add('status',text));
      const granted = types.length > 0 && types.every(text=>norm(text)==='concedida');
      value(block,'numero de resolucion','nro de resolucion').filter(numbered).forEach(text=>add('resolution',text));
      value(block,'fecha de concesion',...(granted?['fecha']:[])).forEach(text=>add('granted',date(text)));
      value(block,'numero de registro',...(granted?['numero']:[])).filter(numbered).forEach(text=>add('registration',text));
      value(block,'vencimiento','fecha de vencimiento').forEach(text=>add('expires',date(text)));
    });
    section('observaciones',['observations'],block=>{
      value(block,'observacion','observaciones').filter(text=>/^(?:observacion formal|observacion de fondo|vista administrativa|falta de documentacion)$/i.test(norm(text))).forEach(text=>add('observations',text));
    });
    for (const key of ['status','examination']) if (!fields[key] && !ambiguous.has(key)) unparsed.add(key);
    return {fields,ambiguous:[...ambiguous],absent:[...absent],unparsed:[...unparsed]};
  }

  function parseInpiExcerpt(text, act) {
    const clean = value => value.normalize('NFKC').replace(/[\u200B-\u200F\uFEFF]/g,'').trim();
    const normal = value => clean(value).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ');
    const digits = value => value.replace(/\D/g,'');
    const lines = text.split(/\r?\n/).map(clean).filter(Boolean);
    const evidence = lines.join('\n');
    const expected = String(act || '');
    const portalHeadings = inpiActHeadings(evidence);
    if (portalHeadings.length) {
      verifyInpiAct(portalHeadings, expected);
      return parseInpiPortal(textInpiSections(lines), expected);
    }
    const actNumbers = [...evidence.matchAll(/\bacta(?:\s*\/\s*expediente)?\s*(?:n(?:ro|umero|úmero)?[.°ºo]*\s*)?[:–-]?\s*((?:\d[. ]?){6,10})(?![\d/])/giu)]
      .map(match => digits(match[1]));
    if (!expected || !actNumbers.includes(expected)) throw new Error('El contenido debe incluir el número de acta de este expediente.');
    if (actNumbers.some(number => number !== expected)) throw new Error('Se detectaron varias actas o un acta distinta. Importá solo el expediente correspondiente.');

    const aliases = new Map(inpiFields.map(([key,label]) => [normal(label),key]));
    for (const [label,key] of Object.entries({
      'estado':'status','estado del tramite':'status','estado de la solicitud':'status',
      'publicacion':'published','fecha publicacion':'published','fecha de publicacion en boletin':'published',
      'numero de boletin':'bulletin','nro boletin':'bulletin','nro de boletin':'bulletin','boletin de marcas':'bulletin',
      'fecha de inicio de oposiciones':'oppositionStart','fecha limite de oposicion':'oppositionEnd',
      'oposicion':'oppositions','observacion':'observations','movimientos':'administrativeMovements',
      'nro de resolucion':'resolution','nro resolucion':'resolution','resolucion n°':'resolution',
      'fecha concesion':'granted','nro de registro':'registration','registro definitivo':'registration',
      'fecha de vencimiento':'expires','vigencia hasta':'expires'
    })) aliases.set(label,key);
    const expectedDates = new Set(inpiFields.filter(([, ,type]) => type === 'date').map(([key]) => key));
    const inputs = new Map();
    function collect(key, raw) {
      if (!key || typeof raw !== 'string') return;
      let value = clean(raw).replace(/\s+/g,' ');
      if (inpiPlaceholder(value) || /^(?:[-–—.]+|s\/d|n\/?a|sin datos|no informado|sin verificar|pendiente de verificacion)$/i.test(normal(value))) return;
      if (key === 'notices' && !/^(?:notificaci[oó]n:\s*)?\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}$/i.test(value)) return;
      if (key === 'act' && value !== expected) return;
      if (key === 'class' && !/^(?:[1-9]|[1-3]\d|4[0-5])$/.test(value)) return;
      if (expectedDates.has(key)) {
        const local = value.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
        if (local) value = [local[3],local[2].padStart(2,'0'),local[1].padStart(2,'0')].join('-');
        if (!day(value)) return;
      }
      if (['bulletin','registration','resolution'].includes(key) && !/^\d[\d./-]{0,30}$/.test(value)) return;
      if (!value || value.length > 240 || /\b(?:dni|cuit|cuil|domicilio|titular|correo electrónico)\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(value)) return;
      if (!inputs.has(key)) inputs.set(key,new Set());
      inputs.get(key).add(value);
    }
    let section = '';
    const sectionKeys = {
      publicacion: { fecha:'published', numero:'bulletin','nro.':'bulletin' },
      resolucion: { vencimiento:'expires' }
    };
    const sections = {'publicacion':'publicacion','publicacion y oposiciones':'publicacion','resolucion':'resolucion','oposiciones':'other','observaciones':'other','datos generales':'other','examen de fondo':'other','titulares':'private','titularidad':'private','clases':'other','movimientos administrativos':'other'};
    const sectionKey = (label, context) => sectionKeys[context]?.[label] || aliases.get(label);
    const columns = line => line.split(/\t+| {2,}/).map(clean).filter(Boolean);
    for (let i=0;i<lines.length;i++) {
      const line = lines[i], label = normal(line).replace(/:$/,'');
      if (Object.hasOwn(sections,label)) { section=sections[label]; continue; }
      if (section === 'private') continue;
      const cells = columns(line);
      if (section === 'publicacion' && cells.length >= 2 && cells.every(cell => ['fecha','numero','nro.','tipo'].includes(normal(cell)))) {
        const values = columns(lines[i+1] || '');
        if (values.length === cells.length) cells.forEach((cell,index) => collect(sectionKey(normal(cell),section), values[index]));
        continue;
      }
      for (const cell of cells) {
        const pair = cell.match(/^([^:]{2,45}):\s*(.*)$/);
        if (pair) collect(sectionKey(normal(pair[1]),section),pair[2]);
      }
      if (cells.length === 2) collect(sectionKey(normal(cells[0]),section),cells[1]);
      const key = sectionKey(label,section);
      const next = lines[i+1] || '';
      const nextLabel = normal(next);
      const isStateValue = key === 'status' && /^(?:examen de fondo|examen de forma|en tramite|concedida|denegada|oposiciones?)$/.test(nextLabel);
      if (key && next && !/^(?:otro|extras|ninguno|no se encontraron registros)$/i.test(next) && next.length <= 240 && !next.includes(':') &&
        (isStateValue || !sectionKey(nextLabel,section) && !Object.hasOwn(sections,nextLabel))) collect(key,next);
      // Las fechas o números genéricos de la resolución no prueban una concesión.
      if (section === 'resolucion') {
        for (const cell of cells) {
          const pair = cell.match(/^tipo\s*:\s*(concedida|denegada|rechazada)$/i);
          if (pair) collect('status',pair[1]);
        }
      }
    }
    const fields = {}, ambiguous = [];
    for (const [key,values] of inputs) {
      if (values.size > 1) ambiguous.push(key);
      else fields[key] = values.values().next().value;
    }
    // Un encabezado de resolución puede pertenecer a una denegatoria. Preferir
    // fechas y números rotulados explícitamente antes de inferir su significado.
    return {fields,ambiguous};
  }

  function validate(kind, raw) {
    const fields = sections[kind]?.[1];
    if (!fields || !raw || typeof raw !== 'object') throw new Error('Registro inválido.');
    const result = {};
    for (const [key, label, type, required] of fields) {
      if (type === 'reminders') {
        result[key] = reminders.filter(value => Array.isArray(raw[key]) && raw[key].includes(value));
        continue;
      }
      if (raw[key] != null && typeof raw[key] !== 'string') throw new Error('Valor inválido en ' + label + '.');
      const value = (raw[key] || '').trim();
      if ((required && !value) || value.length > (type === 'textarea' ? 6000 : 240) ||
        (value && ((type === 'date' && !day(value)) || (Array.isArray(type) && !type.includes(value)) || (type === 'url' && !/^https?:\/\//i.test(value))))) {
        throw new Error('Revisá el campo ' + label + '.');
      }
      if (value) result[key] = value;
    }
    if (kind === 'brand') {
      if (result.status && !result.source) throw new Error('Indicá la fuente que confirma el estado oficial.');
      if (result.oppositionStart && result.oppositionEnd && result.oppositionStart > result.oppositionEnd) throw new Error('El fin de oposiciones debe ser posterior al inicio.');
    }
    if (kind === 'defense') {
      if (result.act && !/^\d{6,10}$/.test(result.act)) throw new Error('Ingresá un número de acta válido.');
      if (result.class && !/^(?:[1-9]|[1-3]\d|4[0-5])$/.test(result.class)) throw new Error('Ingresá una clase del 1 al 45.');
      if (result.published && !result.source) throw new Error('Indicá la fuente que confirma la publicación.');
      if (result.date && result.published && result.date < result.published) throw new Error('El vencimiento es anterior a la publicación.');
      if (result.published) result.opposition = oppositionEstimate(result.published);
    }
    return result;
  }

  function daysUntil(date, base = today()) {
    return day(date) && day(base) ? (Date.parse(date) - Date.parse(base)) / 86400000 : null;
  }

  function oppositionEstimate(date) {
    if (!day(date)) return '';
    return new Date(Date.parse(date) + 30 * 86400000).toISOString().slice(0, 10);
  }

  function reminderLevel(data, base) {
    const days = daysUntil(data.date, base);
    if (days === null || ['Resuelta', 'Descartada'].includes(data.status)) return null;
    if (days < 0) return 'vencida';
    if (days === 0) return 'vence hoy';
    return (data.reminders || []).filter(value => days <= value).sort((a,b) => a-b)[0] ?? null;
  }

  const normalize = value => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const phonetic = value => normalize(value).replace(/qu|c(?=[aou])|k/g, 'k').replace(/v/g, 'b').replace(/z|c(?=[ei])/g, 's').replace(/ll/g, 'y').replace(/h/g, '').replace(/(.)\1+/g, '$1');
  function similarity(a, b) {
    if (!a.length || !b.length) return 0;
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) row[j] = Math.min(row[j-1]+1, previous[j]+1, previous[j-1]+Number(a[i-1]!==b[j-1]));
      previous = row;
    }
    return Math.round(100 * (1-previous[b.length]/Math.max(a.length, b.length)));
  }
  function assess(name, brandClass, relatedClasses = []) {
    const variants = ['CVStudio Argentina', 'CVStudio'];
    const text = Math.max(...variants.map(value => similarity(normalize(value), normalize(name))));
    const sound = Math.max(...variants.map(value => similarity(phonetic(value), phonetic(name))));
    const score = Math.max(text, sound);
    const relevant = brandClass === '42' || relatedClasses.includes(brandClass);
    const risk = brandClass === '42' && score === 100 ? 'Crítico' : relevant && score >= 85 ? 'Alto' : score >= 72 ? 'Medio' : 'Bajo';
    return { text, sound, risk };
  }

  const watchNames = ['CVSTUDIO ARGENTINA','CVSTUDIO','CV STUDIO','CV STUDIO ARGENTINA'];
  function watchConfig(settings = {}) {
    const variants = [...new Set([...watchNames, ...String(settings.variants || '').split(/\r?\n/).map(value=>value.trim())
      .filter(value=>value.length <= 100 && normalize(value).length >= 5).map(value=>value.toUpperCase())])].slice(0,24);
    const classes = ['42', ...new Set(String(settings.classes || '').split(',').map(value=>value.trim())
      .filter(value=>value !== '42' && /^(?:[1-9]|[1-3]\d|4[0-5])$/.test(value)))];
    return {variants,classes,phonetic:settings.phonetic !== 'Desactivada',
      services:settings.ourServices || 'Diseño, desarrollo y alojamiento de sitios web. Diseño, desarrollo y programación de software. Almacenamiento electrónico de datos.'};
  }
  function sharedServiceTerms(ours,theirs) {
    const terms = ['software','programacion','alojamiento','almacenamiento','desarrollo','sitios web','plataformas','electronico','informatica'];
    const left = normalize(ours), right = normalize(theirs);
    return terms.filter(term=>left.includes(normalize(term)) && right.includes(normalize(term)));
  }
  function rankWatchMatch(record,config) {
    if (!config.classes.includes(record.class)) return null;
    const name = normalize(record.title);
    let best = null;
    for (const variant of config.variants) {
      const target = normalize(variant);
      const text = similarity(target,name);
      const sound = config.phonetic ? similarity(phonetic(variant),phonetic(record.title)) : 0;
      const partial = name !== target && name.includes(target);
      if (text < 80 && sound < 85 && !partial) continue;
      const score = Math.max(text,sound,partial ? 90 : 0);
      if (!best || score > best.score) best = {variant,text,sound,partial,score};
    }
    if (!best) return null;
    const risk = record.class === '42' && best.text === 100 ? 'Crítico' :
      best.score >= 90 ? 'Alto' : 'Medio';
    const common = sharedServiceTerms(config.services,record.services || '');
    const reasons = [
      best.text === 100 ? 'Coincidencia textual exacta' : 'Similitud textual: ' + best.text + '%',
      config.phonetic ? 'Similitud fonética: ' + best.sound + '%' : '',
      best.partial ? 'La denominación contiene la variante monitoreada' : '',
      record.class === '42' ? 'Clase prioritaria 42' : 'Clase adicional ' + record.class,
      common.length ? 'Términos de servicios compartidos: ' + common.join(', ') : ''
    ].filter(Boolean);
    return {risk, variant:best.variant, reasons};
  }

  function reviewSource(text) {
    const checks = [
      ['Referencia a un expediente', /portaltramites\.inpi\.gob\.ar[^\s"'<>]*|(?:acta|expediente)\s*(?:n[.°º]*\s*)?[:#-]?\s*\d{5,}/gi],
      ['Identificación personal', /\b(?:DNI|CUIT|CUIL)\s*(?:[:=]\s*)?\d[\d.-]{6,15}/gi],
      ['Datos estructurados sensibles', /["'](?:streetAddress|taxID|vatID|birthDate)["']\s*:/gi],
      ['Posible credencial', /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:api[_-]?secret|access[_-]?token|client[_-]?secret|service[_-]?role[_-]?key|password)["']?\s*[:=]\s*["'][^"'\s]{12,}/gi],
      ['Enlace de almacenamiento público', /\/storage\/v1\/object\/public\//gi]
    ];
    return checks.map(([label, pattern]) => ({ label, count: [...text.matchAll(pattern)].length })).filter(row => row.count);
  }

  const model = { sections, statuses, reminders, inpiFields, parseInpiExcerpt, parseInpiHtml, inpiPlaceholder, safeFilename, validate, today, daysUntil, oppositionEstimate, reminderLevel, assess, watchConfig, rankWatchMatch, sharedServiceTerms, reviewSource };
  if (typeof module !== 'undefined') module.exports = model;
  else window.CVStudioBrandSecurityModel = model;
})();
