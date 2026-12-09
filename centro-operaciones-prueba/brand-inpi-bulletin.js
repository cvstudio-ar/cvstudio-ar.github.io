(() => {
  'use strict';
  const model = typeof module === 'undefined' ? window.CVStudioBrandSecurityModel : require('./brand-security-model.js');
  const months = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
  const normalize = value => value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
  const squash = value => value.replace(/\s+/g,' ').trim();
  const recordHeading = /\(21\)\s*Acta\s+(\d{6,10})\s*[-–—]?\s*\(51\)\s*Clase\s+(\d{1,2})\b/gi;
  const codes = /\((21|22|30|40|44|51|54|55|57|59|73|74)\)/g;

  function isoDate(day,month,year) {
    const iso = [year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
    return model.daysUntil(iso) !== null ? iso : '';
  }
  function bulletinMetadata(lines) {
    const cover = normalize(squash(lines));
    const number = cover.match(/\bboletin(?: de marcas)?\s*(?:nro\.?|n[º°o.]|numero)\s*:?\s*(\d{3,7})\b/i)?.[1];
    const date = cover.match(/\b(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})\b/);
    const published = date && isoDate(date[1],months.indexOf(date[2])+1,date[3]);
    return number && published ? {number,published} : null;
  }
  function readFields(text) {
    const parts = text.split(codes);
    const fields = new Map();
    for (let i=1;i<parts.length;i+=2) {
      if (!fields.has(parts[i])) fields.set(parts[i],squash(parts[i+1]));
    }
    return fields;
  }
  function createBulletinScanner(config, ownAct) {
    let meta, starts, pending = '';
    let pages = 0, readable = 0, entries = 0, unnamed = 0, watched = 0, skippedOwn = 0;
    const matches = [];
    const seen = new Set();
    function record(header, body) {
      if (!/^(?:[1-9]|[1-3]\d|4[0-5])$/.test(header[2])) return;
      const act = header[1], brandClass = header[2];
      const key = act + ':' + brandClass;
      if (seen.has(key)) return;
      seen.add(key);
      entries++;
      const monitored = config.classes.includes(brandClass);
      if (monitored) watched++;
      const fields = readFields(body);
      const title = fields.get('54');
      if (!title || title.length > 200 || !/\p{L}/u.test(title)) {
        if (monitored) unnamed++;
        return;
      }
      if (act === String(ownAct)) { skippedOwn++; return; }
      const date = fields.get('44')?.match(/^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      const published = (date && isoDate(date[1],date[2],date[3])) || meta.published;
      const officialServices = fields.get('57') || '';
      const services = officialServices.replace(/\bhttps?:\/\/\S+/gi,'').trim();
      const candidate = {act,class:brandClass,title,services:services.slice(0,2400)};
      const ranking = model.rankWatchMatch(candidate,config);
      if (!ranking) return;
      if (matches.length >= 200) throw new Error('El boletín superó el límite de 200 coincidencias. Acotá las variantes o las clases de vigilancia.');
      matches.push({...candidate,...ranking,published,opposition:model.oppositionEstimate(published),
        servicesPartial:services.length > 2400 || /limitaci[oó]n.*completa/i.test(services)});
    }
    function readPage(text) {
      pages++;
      if (text.trim().length > 20) readable++;
      if (!meta && pages <= 6) meta = bulletinMetadata(text);
      if (!meta) return;
      if (!starts) starts = /\bmarcas nuevas\b/i.test(normalize(text));
      if (!starts) return;
      const clean = text.split('\n').filter(line=>!/^(?:\s*BOLET[IÍ]N DE MARCAS\s+N|\s*P[aá]gina\s+\d+\s*$)/i.test(line)).join('\n');
      const joined = pending + '\n' + clean;
      const headers = [...joined.matchAll(recordHeading)];
      for (let i=0;i+1<headers.length;i++) {
        record(headers[i],joined.slice(headers[i].index+headers[i][0].length,headers[i+1].index));
      }
      pending = headers.length ? joined.slice(headers.at(-1).index) : joined;
      if (pending.length > 160000) throw new Error('Se perdió la estructura de las solicitudes en el PDF. Revisá que sea un boletín oficial de marcas nuevas con texto seleccionable.');
    }
    function finish() {
      const last = [...pending.matchAll(recordHeading)][0];
      if (last) record(last,pending.slice(last.index+last[0].length));
      if (!meta || !starts || !entries) throw new Error('No se reconoció un Boletín de Marcas Nuevas del INPI con solicitudes legibles.');
      return {...meta,pages,readable,entries,unnamed,watched,skippedOwn,matches};
    }
    return {readPage,finish};
  }
  const bulletin = {createBulletinScanner};
  if (typeof module === 'undefined') window.CVStudioInpiBulletin = bulletin;
  else module.exports = bulletin;
})();
