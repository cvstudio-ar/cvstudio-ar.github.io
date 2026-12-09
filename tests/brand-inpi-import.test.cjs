'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseInpiExcerpt } = require('../centro-operaciones-prueba/brand-security-model.js');

test('extracts administrative fields from a complete pasted expediente without retaining personal fields', () => {
  const text = [
    'Resultado de acta 1234567', 'Datos generales', 'Estado del expediente', 'Examen de fondo',
    'Titular: Dato privado', 'Domicilio legal: Dato privado', 'Publicación',
    'Fecha\tNúmero\tTipo', '09/12/2026\t1234\tPublicación'
  ].join('\n');
  assert.deepEqual(parseInpiExcerpt(text,'1234567'), {
    fields:{status:'Examen de fondo',published:'2026-12-09',bulletin:'1234'},
    ambiguous:[]
  });
});

test('rejects a different expediente and excludes conflicting observations or invalid dates', () => {
  assert.throws(() => parseInpiExcerpt('Acta: 1234567\nActa: 7654321\nEstado: Vista','1234567'));
  assert.deepEqual(parseInpiExcerpt('Acta: 1234567\nEstado: Vista\nEstado: En trámite\nFecha de publicación: 31/02/2026','1234567'),
    {fields:{},ambiguous:['status']});
});

test('does not interpret a resolution date and number as a grant', () => {
  assert.deepEqual(parseInpiExcerpt('Acta: 1234567\nResolución\nFecha: 09/12/2026\nNúmero: 1234567\nTipo: Denegada','1234567'),
    {fields:{status:'Denegada'},ambiguous:[]});
});
