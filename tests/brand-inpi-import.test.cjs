'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { parseInpiExcerpt } = require('../centro-operaciones-prueba/brand-security-model.js');

const capturedFile = process.env.CVSTUDIO_INPI_CAPTURE;
test('reconciles the official case copy with verified facts and retains only administrative fields',
  { skip:!capturedFile && 'Provide the locally reviewed, redacted official capture' }, () => {
    const text = fs.readFileSync(capturedFile, 'utf8');
    const act = process.env.CVSTUDIO_INPI_ACT;
    const result = parseInpiExcerpt(text, act);
    assert.deepEqual(result, {
      fields:{act,title:'CVSTUDIO ARGENTINA',class:'42',type:'Denominativa',filed:'2026-12-07',
        location:'2026-12-08 Sector Estudio Fondo 583/25'},
      absent:['administrativeMovements','published','bulletin','oppositions','oppositionStart','oppositionEnd',
        'notices','resolution','granted','registration','expires','observations'],
      unparsed:['status','examination'],
      ambiguous:[]
    });
});

test('rejects a different expediente and excludes conflicting observations or invalid dates', () => {
  assert.throws(() => parseInpiExcerpt('Acta: 1234567\nActa: 7654321\nEstado: Vista','1234567'));
  assert.deepEqual(parseInpiExcerpt('Acta: 1234567\nEstado: Vista\nEstado: En trámite\nFecha de publicación: 31/02/2026','1234567'),
    {fields:{},ambiguous:['status']});
});

test('accepts a copied expediente heading concatenated with its navigation and ignores table headers', () => {
  const text = [
    'Resultado de acta 1234567Inicio Resultado de Marcas',
    'DATOS GENERALES', 'PRESENTACIÓN: 07/12/2026 01:03:17',
    'TITULARIDAD', 'CLASE: 42', 'VISTAS Y NOTIFICACIONES',
    'CONTESTACIÓN', 'FECHA', 'FEC NOTIF', 'TIPO', 'EXTRAS', 'No se encontraron registros'
  ].join('\r\n');
  const result = parseInpiExcerpt(text, '1234567');
  assert.deepEqual(result.fields, {act:'1234567',filed:'2026-12-07',class:'42'});
  assert.deepEqual(result.absent, ['notices']);
  assert.throws(() => parseInpiExcerpt(text,'7654321'), /expediente de esta acta/);
});

test('does not interpret a resolution date and number as a grant', () => {
  assert.deepEqual(parseInpiExcerpt('Acta: 1234567\nResolución\nFecha: 09/12/2026\nNúmero: 1234567\nTipo: Denegada','1234567'),
    {fields:{status:'Denegada'},ambiguous:[]});
});
