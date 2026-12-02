import { days, imageUrl, readContent, resetContent, saveContent, socialUrl } from '../content.js?v=8';
import { differentialIcons } from '../about.js?v=5';
import { parseHours } from '../hours.js';
import { customDirections } from '../maps.js';

const sessionKey = 'cvstudio.demo-monzon.session.v1';
const byId = id => document.getElementById(id);
const login = byId('login');
const loginForm = byId('login-form');
const editor = byId('editor');
const editorForm = byId('editor-form');
const status = byId('save-status');
const menu = [...editor.querySelectorAll('.editor-nav a')];
const modules = [...editor.querySelectorAll('[data-module]')];
let draft;
let signedIn = false;
let pendingImages = 0;
let dirty = false;

const sections = {
  products: { target: 'product-fields', label: 'Producto', count: 'product-count' },
  services: { target: 'service-fields', label: 'Servicio', count: 'service-count' },
  projects: { target: 'project-fields', label: 'Trabajo', count: 'project-count' },
  differentials: { target: 'difference-fields', label: 'Diferencial' }
};

function updateCounts() {
  for (const [key, section] of Object.entries(sections)) {
    if (section.count) byId(section.count).textContent = draft[key].filter(item => item.visible).length;
  }
}

function markDirty() {
  dirty = true;
  status.textContent = 'Tenés cambios sin guardar.';
}

function showModule(id, { focus = false, updateUrl = false } = {}) {
  const link = menu.find(item => item.hash === '#' + id) ?? menu[0];
  const active = link.hash.slice(1);
  const title = byId('module-title');
  for (const panel of modules) panel.hidden = panel.id !== active;
  for (const item of menu) {
    if (item === link) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  title.textContent = byId('module-path').textContent = link.textContent;
  if (updateUrl && location.hash !== link.hash) history.pushState(null, '', link.hash);
  if (focus) {
    window.scrollTo(0, 0);
    title.focus({ preventScroll: true });
  }
}

function button(label, action) {
  const control = document.createElement('button');
  control.type = 'button';
  control.className = 'button secondary';
  control.textContent = label;
  control.addEventListener('click', action);
  return control;
}

function field(parent, data, key, label, type = 'text', options = {}) {
  const wrapper = document.createElement('label');
  const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
  if (input instanceof HTMLInputElement) input.type = type;
  input.value = data[key] ?? '';
  input.required = options.required !== false;
  input.maxLength = options.maxLength ?? (type === 'textarea' ? 700 : 240);
  if (type === 'number') {
    input.min = options.min;
    input.max = options.max;
    input.step = options.step;
  }
  if (options.descriptionId) input.setAttribute('aria-describedby', options.descriptionId);
  if (type === 'tel') input.pattern = '[+0-9 .\\(\\)\\-]{8,24}';
  if (type === 'textarea') wrapper.className = 'full';
  function update() {
    const trimmed = input.value.trim();
    data[key] = options.preserveLines ? input.value : trimmed;
    let message = '';
    if (input.required && !trimmed) message = 'Completá este campo.';
    if (type === 'url' && trimmed && !socialUrl(data[key])) message = 'Ingresá un enlace válido que empiece con https://.';
    if (type === 'tel' && !/^([1-9][0-9]{7,14})$/.test(data[key].replace(/\D/g, ''))) {
      message = 'Ingresá el número completo con código de país, por ejemplo +54 9 11 2823-5850.';
    }
    if (!message && options.validate) message = options.validate(data[key]);
    input.setCustomValidity(message);
  }
  input.addEventListener('input', update);
  update();
  wrapper.append(label, input);
  parent.append(wrapper);
  return input;
}

function checkField(parent, data, key, label) {
  const wrapper = document.createElement('label');
  wrapper.className = 'check-row';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = Boolean(data[key]);
  input.addEventListener('change', () => { data[key] = input.checked; });
  wrapper.append(input, label);
  parent.append(wrapper);
  return input;
}

function iconField(parent, item) {
  const wrapper = document.createElement('label');
  const select = document.createElement('select');
  for (const [key, icon] of Object.entries(differentialIcons)) select.add(new Option(icon.label, key));
  select.value = Object.hasOwn(differentialIcons, item.icon) ? item.icon : 'shield';
  select.addEventListener('change', () => { item.icon = select.value; });
  wrapper.append('Icono', select);
  parent.append(wrapper);
}

function imageField(parent, data, key, label, { onImage, removable = false } = {}) {
  const field = document.createElement('div');
  field.className = 'image-field';
  const wrapper = document.createElement('label');
  const input = document.createElement('input');
  const preview = document.createElement('img');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/webp,image/avif';
  preview.alt = 'Vista previa';
  preview.className = 'image-preview';
  function refresh() {
    const source = imageUrl(data[key]);
    preview.hidden = !source;
    if (source) preview.src = source.startsWith('assets/') ? '../' + source : source;
    if (remove) remove.hidden = !source;
  }
  const remove = removable ? button(removable, () => {
    if (!window.confirm('¿Quitar la imagen actual? El cambio se aplicará al guardar.')) return;
    data[key] = '';
    refresh();
    markDirty();
    input.focus();
  }) : null;
  refresh();
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    pendingImages += 1;
    byId('save').disabled = true;
    byId('reset').disabled = true;
    byId('logout').disabled = true;
    input.disabled = true;
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error('El archivo supera los 15 MB.');
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const maximum = key === 'logo' || key === 'shutterSymbol' ? 420 : key === 'heroImage' ? 1600 : 1000;
      const scale = Math.min(1, maximum / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const source = canvas.toDataURL('image/webp', .79);
      if (!imageUrl(source)) throw new Error('El navegador no pudo convertir la imagen a WebP.');
      if (onImage) onImage(source);
      else data[key] = source;
      refresh();
      markDirty();
      status.textContent = 'Imagen preparada. Guardá los cambios para publicarla en este navegador.';
    } catch (error) {
      status.textContent = error instanceof DOMException ? 'No se pudo abrir la imagen. Probá con un archivo JPG, PNG o WebP.' : error.message;
    } finally {
      pendingImages -= 1;
      byId('save').disabled = pendingImages > 0;
      byId('reset').disabled = pendingImages > 0;
      byId('logout').disabled = pendingImages > 0;
      input.value = '';
      input.disabled = false;
    }
  });
  wrapper.append(label, input, preview);
  field.append(wrapper);
  if (remove) field.append(remove);
  parent.append(field);
}

function galleryField(parent, item) {
  const gallery = document.createElement('div');
  gallery.className = 'gallery-field full';
  const list = document.createElement('ul');
  function refresh() {
    list.replaceChildren();
    item.images.forEach((source, index) => {
      const src = imageUrl(source);
      if (!src) return;
      const row = document.createElement('li');
      const preview = document.createElement('img');
      preview.src = src.startsWith('assets/') ? '../' + src : src;
      preview.alt = 'Imagen adicional ' + (index + 1);
      preview.className = 'image-preview';
      const remove = button('Quitar', () => {
        if (!window.confirm('¿Quitar esta imagen adicional? El cambio se aplicará al guardar.')) return;
        item.images.splice(index, 1);
        refresh();
        markDirty();
        gallery.querySelector('input').focus();
      });
      remove.setAttribute('aria-label', 'Quitar imagen adicional ' + (index + 1));
      row.append(preview, remove);
      list.append(row);
    });
  }
  gallery.append(list);
  imageField(gallery, {}, 'image', 'Agregar imagen adicional', {
    onImage: source => {
      if (!item.images.includes(source)) item.images.push(source);
      refresh();
    }
  });
  refresh();
  parent.append(gallery);
}

function renderCollection(key, focusIndex) {
  const { target, label } = sections[key];
  const list = byId(target);
  const items = draft[key];
  let focus;
  list.replaceChildren();
  if (!items.length) {
    const empty = document.createElement('p');
    empty.className = 'collection-empty';
    empty.textContent = 'Todavía no hay elementos en esta sección.';
    list.append(empty);
  }
  items.forEach((item, index) => {
    const entry = document.createElement('fieldset');
    entry.className = 'entry';
    const legend = document.createElement('legend');
    legend.textContent = label + ' ' + (index + 1);
    const fields = document.createElement('div');
    fields.className = 'fields';
    const title = field(fields, item, 'title', 'Nombre');
    if (focusIndex === index) focus = title;
    if (key === 'products') {
      field(fields, item, 'category', 'Categoría', 'text', { required: false, maxLength: 100 });
      field(fields, item, 'description', 'Descripción corta', 'textarea', { preserveLines: true });
      field(fields, item, 'details', 'Descripción ampliada', 'textarea', { preserveLines: true, required: false, maxLength: 2000 });
      field(fields, item, 'features', 'Características (una por línea)', 'textarea', { required: false, maxLength: 1200 });
      imageField(fields, item, 'image', 'Imagen principal', { removable: 'Quitar imagen principal' });
      galleryField(fields, item);
    } else if (key === 'differentials') {
      iconField(fields, item);
    } else {
      field(fields, item, 'description', 'Descripción', 'textarea', { preserveLines: true });
      imageField(fields, item, 'image', 'Imagen');
    }

    const actions = document.createElement('div');
    actions.className = 'actions';
    const visible = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = item.visible;
    checkbox.addEventListener('change', () => { item.visible = checkbox.checked; updateCounts(); });
    visible.append(checkbox, 'Visible en el sitio');

    function move(offset) {
      const destination = index + offset;
      [items[index], items[destination]] = [items[destination], items[index]];
      renderCollection(key, destination);
      markDirty();
    }
    const up = button('Subir', () => move(-1));
    const down = button('Bajar', () => move(1));
    up.disabled = index === 0;
    down.disabled = index === items.length - 1;
    const remove = button('Eliminar', () => {
      if (window.confirm('¿Eliminar este elemento? El cambio se aplicará al guardar.')) {
        items.splice(index, 1);
        renderCollection(key, Math.min(index, items.length - 1));
        markDirty();
        if (!items.length) document.querySelector('[data-add="' + key + '"]').focus();
      }
    });
    actions.append(visible, up, down, remove);
    entry.append(legend, fields, actions);
    list.append(entry);
  });
  updateCounts();
  focus?.focus();
}

function renderEditor() {
  const identity = byId('identity-fields');
  const hero = byId('hero-fields');
  const heroBenefits = byId('hero-benefit-fields');
  const about = byId('about-fields');
  const shutter = byId('shutter-fields');
  const welder = byId('welder-fields');
  const contact = byId('contact-fields');
  const map = byId('map-fields');
  const hours = byId('hours-fields');
  for (const section of [identity, hero, heroBenefits, about, shutter, welder, contact, map, hours]) section.replaceChildren();
  field(hero, draft, 'heroLead', 'Título de portada', 'text', { maxLength: 90 });
  field(hero, draft, 'heroHighlight', 'Texto destacado de portada', 'text', { maxLength: 65 });
  field(hero, draft, 'heroDescription', 'Descripción de portada', 'textarea', { preserveLines: true });
  imageField(hero, draft, 'heroImage', 'Imagen de portada');
  draft.heroBenefits.forEach((_, index) => {
    field(heroBenefits, draft.heroBenefits, index, 'Diferencial ' + (index + 1), 'text', { maxLength: 55 });
  });
  imageField(identity, draft, 'logo', 'Logotipo');
  field(about, draft, 'aboutTitle', 'Título de Nosotros');
  field(about, draft, 'aboutText', 'Texto de Nosotros', 'textarea', { preserveLines: true, maxLength: 2600 });
  checkField(shutter, draft, 'shutterEnabled', 'Activar la apertura de la cortina');
  field(shutter, draft, 'shutterDuration', 'Duración de apertura en segundos', 'number', { min: .6, max: 4, step: .1 });
  field(shutter, draft, 'shutterColor', 'Color del círculo', 'color');
  imageField(shutter, draft, 'shutterSymbol', 'Cambiar el símbolo central', { removable: 'Restaurar símbolo de Monzón' });
  const photoMode = checkField(welder, draft, 'aboutUsePhoto', 'Mostrar la fotografía en lugar del SVG');
  checkField(welder, draft, 'illustrationAnimated', 'Animar la ilustración');
  checkField(welder, draft, 'weldSparks', 'Mostrar chispas');
  checkField(welder, draft, 'weldReflections', 'Activar reflejos del visor');
  field(welder, draft, 'weldIntensity', 'Intensidad de los destellos (%)', 'number', { min: 0, max: 100, step: 1 });
  imageField(welder, draft, 'aboutImage', 'Subir fotografía del operario', {
    onImage: source => {
      draft.aboutImage = source;
      photoMode.checked = draft.aboutUsePhoto = true;
    }
  });
  field(identity, draft, 'red', 'Color principal', 'color');
  field(identity, draft, 'graphite', 'Color secundario', 'color');
  field(contact, draft, 'phone', 'WhatsApp comercial', 'tel');
  field(contact, draft, 'urgent', 'WhatsApp de urgencias', 'tel');
  field(contact, draft, 'email', 'Correo principal', 'email');
  field(contact, draft, 'otherEmail', 'Correo secundario', 'email', { required: false });
  field(map, draft, 'location', 'Dirección comercial');
  field(map, draft, 'mapQuery', 'Ubicación del marcador', 'text', {
    required: false, descriptionId: 'map-query-help'
  });
  field(map, draft, 'mapLink', 'Enlace de Google Maps', 'url', {
    required: false, maxLength: 2048, descriptionId: 'map-link-help',
    validate: value => !value || customDirections(value) ? '' : 'Ingresá un enlace de indicaciones de Google Maps que incluya un destino.'
  });
  field(map, draft, 'mapTitle', 'Título de la sección', 'text', { maxLength: 80 });
  field(map, draft, 'mapHeight', 'Altura en escritorio (px)', 'number', { min: 200, max: 600, step: 1 });
  field(map, draft, 'mapMobileHeight', 'Altura en celular (px)', 'number', { min: 200, max: 600, step: 1 });
  checkField(map, draft, 'mapVisible', 'Mostrar la sección del mapa');
  field(contact, draft, 'facebook', 'Facebook', 'url');
  field(contact, draft, 'instagram', 'Instagram', 'url');
  field(contact, draft, 'message', 'Mensaje inicial de WhatsApp', 'textarea');
  days.forEach((day, index) => field(hours, draft.hours, index, day, 'text', {
    maxLength: 100,
    descriptionId: 'hours-format',
    validate: value => parseHours(value) === null ? 'Ingresá un horario válido, «Cerrado» o «24 horas».' : ''
  }));
  byId('welcome-setting').checked = draft.showWelcome;
  for (const key of Object.keys(sections)) renderCollection(key);
}

function updateSession(active) {
  signedIn = active;
  login.hidden = active;
  editor.hidden = !active;
  byId('logout').hidden = !active;
  if (active) {
    draft = readContent();
    renderEditor();
    showModule(location.hash.slice(1));
  }
}

loginForm.addEventListener('submit', event => {
  event.preventDefault();
  const { username, password } = loginForm.elements;
  if (username.value.trim().toLowerCase() !== byId('demo-username').textContent ||
      password.value !== byId('demo-password').textContent) {
    byId('login-status').textContent = 'Usuario o contraseña incorrectos.';
    password.select();
    return;
  }
  try {
    sessionStorage.setItem(sessionKey, 'active');
  } catch {
    // Access is available for this page if the browser disables session storage.
  }
  loginForm.reset();
  byId('login-status').textContent = '';
  updateSession(true);
  byId('module-title').focus();
});

byId('logout').addEventListener('click', () => {
  if (dirty && !window.confirm('¿Cerrar sesión y descartar los cambios sin guardar?')) return;
  try {
    sessionStorage.removeItem(sessionKey);
  } catch {
    // The in-memory session is still cleared.
  }
  dirty = false;
  status.textContent = '';
  updateSession(false);
  loginForm.elements.username.focus();
});

for (const add of document.querySelectorAll('[data-add]')) {
  add.addEventListener('click', () => {
    const key = add.dataset.add;
    const item = key === 'differentials' ? { title: '', icon: 'shield', visible: true }
      : { title: '', description: '', image: '', visible: true };
    if (key === 'products') Object.assign(item, { category: '', details: '', features: '', images: [] });
    draft[key].push(item);
    renderCollection(key, draft[key].length - 1);
    markDirty();
  });
}

editor.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  showModule(link.hash.slice(1), { focus: true, updateUrl: true });
});
window.addEventListener('hashchange', () => {
  if (signedIn) showModule(location.hash.slice(1), { focus: true });
});
window.addEventListener('beforeunload', event => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = '';
  }
});
editorForm.addEventListener('input', markDirty);
editorForm.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing && event.target instanceof HTMLInputElement &&
      ['text', 'tel', 'url', 'email', 'number'].includes(event.target.type)) event.preventDefault();
});
byId('welcome-setting').addEventListener('change', event => { draft.showWelcome = event.target.checked; });

editorForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!signedIn || pendingImages) return;
  const invalid = [...editorForm.elements].find(control => control.willValidate && !control.validity.valid);
  if (invalid) {
    showModule(invalid.closest('[data-module]').id, { focus: true, updateUrl: true });
    status.textContent = 'Revisá el campo indicado antes de guardar.';
    invalid.reportValidity();
    return;
  }
  try {
    saveContent(draft);
    dirty = false;
    status.textContent = 'Cambios guardados en este navegador.';
  } catch (error) {
    status.textContent = error.name === 'QuotaExceededError'
      ? 'Se agotó el espacio del navegador. Usá imágenes más livianas o eliminá contenido e intentá nuevamente.'
      : 'El navegador no permitió guardar los cambios.';
  }
});

byId('reset').addEventListener('click', () => {
  if (!signedIn || pendingImages || !window.confirm('¿Restaurar los datos iniciales? Se perderán las ediciones guardadas en este navegador.')) return;
  try {
    resetContent();
    draft = readContent();
    renderEditor();
    dirty = false;
    status.textContent = 'Datos iniciales restaurados.';
  } catch {
    status.textContent = 'El navegador no permitió restablecer los datos.';
  }
});

try {
  updateSession(sessionStorage.getItem(sessionKey) === 'active');
} catch {
  updateSession(false);
}
loginForm.querySelector('button').disabled = false;
