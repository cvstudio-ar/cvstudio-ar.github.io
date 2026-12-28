const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(require.resolve('../js/season-campaign.js'), 'utf8');
const enabled = {
  decoration_enabled: true, snow_enabled: true, offer_enabled: true,
  title: 'Web personalizada por', price: 55000, description: 'Hosting incluido.',
  starts_on: '2026-12-20', ends_on: '2026-12-21', updated_at: '1'
};

async function setup(row, { reduced = false, narrow = false, offline = false } = {}) {
  const classes = new Set();
  const details = new Map();
  const intervals = [];
  const mounted = new Set();
  const snow = { childElementCount: 0, remove() {
    mounted.delete('snow');
    snow.childElementCount = 0;
  }, replaceChildren: fragment => {
    snow.childElementCount = fragment.items.length;
  } };
  const promotion = { get hidden() { return !mounted.has('promotion'); }, remove() {
    mounted.delete('promotion');
  }, querySelector(selector) {
    if (!details.has(selector)) details.set(selector, {});
    return details.get(selector);
  } };
  const decoration = { remove() { mounted.delete('decoration'); } };
  const actions = { insertAdjacentHTML() { mounted.add('promotion'); } };
  const hero = {
    insertAdjacentHTML() { mounted.add('decoration'); mounted.add('snow'); },
    querySelector: selector => ({
      '.season-snow': snow, '.season-promotion': promotion,
      '.season-decor': decoration, '.hero-actions': actions
    })[selector],
    classList: { toggle: (name, active) => active ? classes.add(name) : classes.delete(name) }
  };
  let time = '2026-12-22T02:59:00Z';
  class TestDate extends Date { constructor() { super(time); } }
  vm.runInNewContext(source, {
    Date: TestDate, Intl, URL, AbortSignal,
    window: { CVSTUDIO_SUPABASE_URL: 'https://example.test', CVSTUDIO_SUPABASE_PUBLISHABLE_KEY: 'public' },
    document: {
      querySelector: () => hero,
      addEventListener() {},
      head: { append() { mounted.add('stylesheet'); } },
      createElement: () => ({ style: { setProperty() {} }, remove() { mounted.delete('stylesheet'); } }),
      createDocumentFragment: () => ({ items: [], append(item) { this.items.push(item); } })
    },
    matchMedia: query => ({ matches: query.includes('reduced') ? reduced : narrow, addEventListener() {} }),
    fetch: async () => ({ ok: !offline, json: async () => [row] }),
    setInterval: fn => intervals.push(fn)
  });
  await new Promise(setImmediate);
  return { classes, promotion, snow, details, mounted, advance(value) { time = value; intervals[0](); } };
}

test('uses Argentine dates and restores the ordinary design after the last day', async () => {
  const page = await setup(enabled);
  assert.equal(page.promotion.hidden, false);
  assert.ok(page.classes.has('season-decorated'));
  page.advance('2026-12-22T03:00:00Z');
  assert.equal(page.promotion.hidden, true);
  assert.equal(page.snow.childElementCount, 0);
  assert.ok(!page.classes.has('season-decorated'));
  assert.equal(page.mounted.size, 0);
  page.advance('2026-12-20T02:59:00Z');
  assert.equal(page.promotion.hidden, true);
});

test('keeps the offer separate and preserves the official WhatsApp message', async () => {
  const page = await setup({ ...enabled, decoration_enabled: false, ends_on: null });
  assert.equal(page.promotion.hidden, false);
  assert.ok(!page.classes.has('season-decorated'));
  assert.equal(page.snow.childElementCount, 0);
  const link = new URL(page.details.get('a').href);
  assert.equal(link.host + link.pathname, 'wa.me/5492964652318');
  assert.equal(link.searchParams.get('text'), '¡Hola, CVStudio! Me interesa la promoción navideña de desarrollo web personalizado por $55.000. Quisiera recibir más información');
  const decor = await setup({ ...enabled, offer_enabled: false }, { narrow: true });
  assert.equal(decor.promotion.hidden, true);
  assert.equal(decor.snow.childElementCount, 15);
});

test('honors reduced motion, snow off and a failed settings request', async () => {
  assert.equal((await setup(enabled, { reduced: true })).snow.childElementCount, 0);
  assert.equal((await setup({ ...enabled, snow_enabled: false })).snow.childElementCount, 0);
  const page = await setup(enabled, { offline: true });
  assert.ok(!page.classes.has('season-decorated'));
  assert.equal(page.promotion.hidden, true);
  assert.equal(page.mounted.size, 0);
});

test('an inactive campaign leaves no holiday elements or stylesheet in the page', async () => {
  const page = await setup({ ...enabled, decoration_enabled: false, snow_enabled: false, offer_enabled: false });
  assert.equal(page.mounted.size, 0);
  assert.equal(page.classes.size, 0);
});

test('administrative form loads, saves independent controls and rejects reversed dates', async () => {
  const admin = fs.readFileSync(require.resolve('../centro-operaciones-prueba/season-campaign.js'), 'utf8');
  const keys = ['decoration_enabled', 'snow_enabled', 'offer_enabled', 'title', 'price', 'description', 'starts_on', 'ends_on'];
  const elements = Object.fromEntries(keys.map(key => [key, {}]));
  const status = {};
  const fieldset = {};
  const reload = { addEventListener() {} };
  let submit;
  let saved;
  const form = {
    elements,
    reportValidity: () => true,
    addEventListener: (_, callback) => { submit = callback; },
    querySelector: selector => ({
      '[data-season-status]': status, '[data-season-fields]': fieldset,
      '[data-season-reload]': reload
    })[selector]
  };
  let allowed = true;
  const window = {
    CVStudioAccess: { canModule: () => allowed },
    cvstudioSupabase: { from: () => {
      const query = {
        select: () => query, eq: () => query,
        single: async () => ({ data: enabled }),
        update(values) { saved = values; return query; },
        maybeSingle: async () => ({ data: { ...saved, updated_at: '2' } })
      };
      return query;
    } }
  };
  vm.runInNewContext(admin, { window });
  const panel = window.CVStudioSeasonCampaign;
  assert.match(panel.render(), /Campañas y temporadas/);
  panel.bind({ querySelector: () => form });
  await new Promise(setImmediate);
  assert.equal(fieldset.disabled, false);
  elements.price.valueAsNumber = 55000;
  elements.decoration_enabled.checked = false;
  elements.ends_on.value = '2026-12-19';
  await submit({ preventDefault() {} });
  assert.equal(saved, undefined);
  elements.ends_on.value = '';
  await submit({ preventDefault() {} });
  assert.equal(saved.decoration_enabled, false);
  assert.equal(saved.offer_enabled, true);
  assert.equal(saved.ends_on, null);
  assert.match(status.textContent, /Campaña guardada/);
  allowed = false;
  assert.equal(panel.render(), '');
});
