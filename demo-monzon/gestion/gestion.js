import { days, imageUrl, readContent, resetContent, saveContent, socialUrl } from '../content.js?v=2';
import { parseHours } from '../hours.js';

const sessionKey = 'cvstudio.demo-monzon.session.v1';
const byId = id => document.getElementById(id);
const login = byId('login');
const loginForm = byId('login-form');
const editor = byId('editor');
const status = byId('save-status');
let draft;
let signedIn = false;
let pendingImages = 0;

const sections = {
  products: { target: 'product-fields', label: 'Producto' },
  services: { target: 'service-fields', label: 'Servicio' }
};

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
  if (options.descriptionId) input.setAttribute('aria-describedby', options.descriptionId);
  if (type === 'tel') input.pattern = '[+0-9 .\\(\\)\\-]{8,24}';
  if (type === 'textarea') wrapper.className = 'full';
  function update() {
    data[key] = input.value.trim();
    let message = '';
    if (input.required && !data[key]) message = 'Completá este campo.';
    if (type === 'url' && !socialUrl(data[key])) message = 'Ingresá un enlace válido que empiece con https://.';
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

function imageField(parent, data, key, label) {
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
  }
  refresh();
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    pendingImages += 1;
    byId('save').disabled = true;
    byId('reset').disabled = true;
    input.disabled = true;
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error('El archivo supera los 15 MB.');
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const maximum = key === 'logo' ? 420 : key === 'heroImage' ? 1600 : 1000;
      const scale = Math.min(1, maximum / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const source = canvas.toDataURL('image/webp', .79);
      if (!imageUrl(source)) throw new Error('El navegador no pudo convertir la imagen a WebP.');
      data[key] = source;
      refresh();
      status.textContent = 'Imagen preparada. Guardá los cambios para publicarla en este navegador.';
    } catch (error) {
      status.textContent = error instanceof DOMException ? 'No se pudo abrir la imagen. Probá con un archivo JPG, PNG o WebP.' : error.message;
    } finally {
      pendingImages -= 1;
      byId('save').disabled = pendingImages > 0;
      byId('reset').disabled = pendingImages > 0;
      input.value = '';
      input.disabled = false;
    }
  });
  wrapper.append(label, input, preview);
  parent.append(wrapper);
}

function renderCollection(key, focusIndex) {
  const { target, label } = sections[key];
  const list = byId(target);
  const items = draft[key];
  let focus;
  list.replaceChildren();
  items.forEach((item, index) => {
    const entry = document.createElement('fieldset');
    entry.className = 'entry';
    const legend = document.createElement('legend');
    legend.textContent = label + ' ' + (index + 1);
    const fields = document.createElement('div');
    fields.className = 'fields';
    const title = field(fields, item, 'title', 'Nombre');
    if (focusIndex === index) focus = title;
    field(fields, item, 'description', 'Descripción', 'textarea');
    imageField(fields, item, 'image', 'Imagen');

    const actions = document.createElement('div');
    actions.className = 'actions';
    const visible = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = item.visible;
    checkbox.addEventListener('change', () => { item.visible = checkbox.checked; });
    visible.append(checkbox, 'Visible en el sitio');

    function move(offset) {
      const destination = index + offset;
      [items[index], items[destination]] = [items[destination], items[index]];
      renderCollection(key, destination);
    }
    const up = button('Subir', () => move(-1));
    const down = button('Bajar', () => move(1));
    up.disabled = index === 0;
    down.disabled = index === items.length - 1;
    const remove = button('Eliminar', () => {
      if (window.confirm('¿Eliminar este elemento? El cambio se aplicará al guardar.')) {
        items.splice(index, 1);
        renderCollection(key, Math.min(index, items.length - 1));
        if (!items.length) document.querySelector('[data-add="' + key + '"]').focus();
      }
    });
    actions.append(visible, up, down, remove);
    entry.append(legend, fields, actions);
    list.append(entry);
  });
  focus?.focus();
}

function renderEditor() {
  const identity = byId('identity-fields');
  const contact = byId('contact-fields');
  const hours = byId('hours-fields');
  for (const section of [identity, contact, hours]) section.replaceChildren();
  field(identity, draft, 'heroLead', 'Título de portada', 'text', { maxLength: 90 });
  field(identity, draft, 'heroHighlight', 'Texto destacado de portada', 'text', { maxLength: 65 });
  field(identity, draft, 'heroDescription', 'Descripción de portada', 'textarea');
  imageField(identity, draft, 'heroImage', 'Imagen de portada');
  imageField(identity, draft, 'logo', 'Logotipo');
  field(identity, draft, 'aboutTitle', 'Título de Nosotros');
  field(identity, draft, 'aboutText', 'Texto de Nosotros', 'textarea');
  imageField(identity, draft, 'aboutImage', 'Imagen de Nosotros');
  field(identity, draft, 'red', 'Color principal', 'color');
  field(identity, draft, 'graphite', 'Color secundario', 'color');
  field(contact, draft, 'phone', 'WhatsApp comercial', 'tel');
  field(contact, draft, 'urgent', 'WhatsApp de urgencias', 'tel');
  field(contact, draft, 'email', 'Correo principal', 'email');
  field(contact, draft, 'otherEmail', 'Correo secundario', 'email', { required: false });
  field(contact, draft, 'location', 'Ubicación');
  field(contact, draft, 'facebook', 'Facebook', 'url');
  field(contact, draft, 'instagram', 'Instagram', 'url');
  field(contact, draft, 'message', 'Mensaje inicial de WhatsApp', 'textarea');
  days.forEach((day, index) => field(hours, draft.hours, index, day, 'text', {
    maxLength: 100,
    descriptionId: 'hours-format',
    validate: value => parseHours(value) === null ? 'Ingresá un horario válido, «Cerrado» o «24 horas».' : ''
  }));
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
  editor.querySelector('h1').setAttribute('tabindex', '-1');
  editor.querySelector('h1').focus();
});

byId('logout').addEventListener('click', () => {
  try {
    sessionStorage.removeItem(sessionKey);
  } catch {
    // The in-memory session is still cleared.
  }
  updateSession(false);
  loginForm.elements.username.focus();
});

for (const add of document.querySelectorAll('[data-add]')) {
  add.addEventListener('click', () => {
    const key = add.dataset.add;
    draft[key].push({ title: '', description: '', image: '', visible: true });
    renderCollection(key, draft[key].length - 1);
  });
}

byId('editor-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!signedIn || pendingImages) return;
  try {
    saveContent(draft);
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
