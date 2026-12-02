import { days, imageUrl, readContent, socialUrl, watchContent } from './content.js?v=8';
import { createAbout } from './about.js?v=5';
import { getCommercialHours } from './hours.js';
import { mapDirections, mapEmbed, mapHeight } from './maps.js';
import { showWelcome } from './welcome.js';

const byId = id => document.getElementById(id);
const dialog = byId('product-dialog');
const renderAbout = createAbout(byId('nosotros'));
const floatingContact = document.querySelector('.whatsapp');
const mobileLayout = window.matchMedia('(max-width: 760px)');
const protectedHeroContent = [...document.querySelectorAll('.hero .actions .button, .benefits ul')];
let contactFrame;
let schedule;
let lastHoursView;
let productTrigger;

function element(tag, value) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  return node;
}

function card(item, container) {
  const text = element('div');
  const source = imageUrl(item.image);
  if (source) {
    const image = element('img');
    image.src = source;
    image.alt = item.title;
    image.loading = 'lazy';
    image.width = 1200;
    image.height = 900;
    container.append(image);
  }
  if (item.category) {
    const category = element('p', item.category);
    category.className = 'card-category';
    text.append(category);
  }
  const description = element('p', item.description);
  description.className = 'card-description';
  text.append(element('h3', item.title), description);
  container.append(text);
  return container;
}

function openProduct(product, whatsapp, trigger) {
  const images = [...new Set([product.image, ...product.images].map(imageUrl).filter(Boolean))];
  const image = byId('product-image');
  const thumbs = byId('product-thumbs');
  const category = byId('product-category');
  const description = byId('product-description');
  const features = String(product.features ?? '').split('\n').map(line => line.trim()).filter(Boolean);
  byId('product-title').textContent = product.title;
  category.textContent = product.category;
  category.hidden = !product.category;
  description.textContent = product.details || product.description;
  description.hidden = !description.textContent;
  byId('product-features').replaceChildren(...features.map(feature => element('li', feature)));
  byId('product-specs').hidden = !features.length;
  byId('product-media').hidden = !images.length;
  thumbs.hidden = images.length < 2;
  thumbs.replaceChildren();
  if (images.length) {
    image.src = images[0];
    image.alt = product.title;
  } else {
    image.removeAttribute('src');
  }
  if (images.length > 1) images.forEach((source, index) => {
    const thumb = element('button');
    const preview = element('img');
    thumb.type = 'button';
    thumb.setAttribute('aria-label', 'Ver imagen ' + (index + 1) + ' de ' + images.length);
    thumb.setAttribute('aria-pressed', String(index === 0));
    preview.src = source;
    preview.alt = '';
    thumb.append(preview);
    thumb.addEventListener('click', () => {
      thumbs.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
      thumb.setAttribute('aria-pressed', 'true');
      image.src = source;
    });
    thumbs.append(thumb);
  });
  byId('product-whatsapp').href = whatsapp + '?text=' + encodeURIComponent('Hola, quisiera consultar por ' + product.title + '.');
  productTrigger = trigger;
  dialog.showModal();
  document.body.classList.add('dialog-open');
}

dialog.addEventListener('close', () => {
  document.body.classList.remove('dialog-open');
  productTrigger?.focus();
});

function renderHours() {
  const { open, visibleDays } = getCommercialHours(schedule);
  const view = JSON.stringify([open, ...visibleDays.map(day => [day, schedule[day]])]);
  if (view === lastHoursView) return;
  lastHoursView = view;

  const status = byId('hours-status');
  const message = open ? 'Abierto ahora' : 'Cerrado';
  if (status.textContent !== message) status.textContent = message;
  status.dataset.open = String(open);
  status.hidden = false;

  const rows = visibleDays.flatMap((day, offset) => {
    const label = element('dt', days[day]);
    const hours = element('dd', schedule[day]);
    if (offset === 0) {
      const badge = element('span', 'Hoy');
      badge.className = 'today-label';
      label.append(' ', badge);
      label.className = hours.className = 'hours-today';
    }
    return [label, hours];
  });
  byId('hours-list').replaceChildren(...rows);
}

function tickHours() {
  renderHours();
  window.setTimeout(tickHours, 60_000 - (Date.now() % 60_000) + 40);
}

function updateFloatingContact() {
  if (contactFrame) return;
  contactFrame = window.requestAnimationFrame(() => {
    contactFrame = null;
    let overlaps = false;
    if (mobileLayout.matches) {
      const button = floatingContact.getBoundingClientRect();
      overlaps = protectedHeroContent.some(area => {
        const target = area.getBoundingClientRect();
        return target.left < button.right && target.right > button.left &&
          target.top < button.bottom && target.bottom > button.top;
      });
    }
    floatingContact.classList.toggle('mobile-overlap', overlaps);
  });
}

function renderMap(data) {
  const section = byId('ubicacion');
  const frame = byId('location-map');
  section.hidden = !data.mapVisible;
  if (section.hidden) {
    frame.hidden = true;
    frame.removeAttribute('src');
    return;
  }
  const location = data.mapQuery.trim() || data.location;
  byId('map-title').textContent = data.mapTitle;
  byId('map-address').textContent = data.location;
  byId('map-directions').href = mapDirections(location, data.mapLink);
  section.style.setProperty('--map-height', mapHeight(data.mapHeight, 280) + 'px');
  section.style.setProperty('--map-mobile-height', mapHeight(data.mapMobileHeight, 220) + 'px');
  const source = mapEmbed(location);
  frame.title = 'Google Maps: ' + location;
  if (frame.getAttribute('src') !== source) frame.src = source;
  frame.hidden = false;
}

function render() {
  const data = readContent();
  const root = document.documentElement;
  if (/^#[a-f0-9]{6}$/i.test(data.red)) root.style.setProperty('--red', data.red);
  if (/^#[a-f0-9]{6}$/i.test(data.graphite)) root.style.setProperty('--graphite', data.graphite);
  byId('hero-lead').textContent = data.heroLead;
  byId('hero-highlight').textContent = data.heroHighlight;
  document.querySelector('.hero-description').textContent = data.heroDescription;
  document.querySelectorAll('.benefits li span').forEach((label, index) => {
    label.textContent = data.heroBenefits[index];
  });
  document.querySelector('.hero-image').src = imageUrl(data.heroImage) || 'assets/portada.webp';
  document.querySelectorAll('.brand img').forEach(image => { image.src = imageUrl(data.logo) || 'assets/logo.webp'; });
  renderAbout(data);
  byId('location').textContent = data.location;
  renderMap(data);
  for (const id of ['facebook', 'instagram']) {
    const link = socialUrl(data[id]);
    if (link) byId(id).href = link;
  }
  const whatsapp = 'https://wa.me/' + data.phone.replace(/\D/g, '');
  const products = data.products.filter(item => item.visible).map(product => {
    const item = card(product, element('article'));
    item.className = 'product-card';
    const trigger = element('button', 'Ver detalle');
    trigger.type = 'button';
    trigger.className = 'product-trigger';
    trigger.setAttribute('aria-label', 'Ver detalle de ' + product.title);
    trigger.addEventListener('click', () => openProduct(product, whatsapp, trigger));
    item.querySelector('div').append(trigger);
    return item;
  });
  byId('product-list').replaceChildren(...(products.length ? products : [element('p', 'Consultanos por las opciones disponibles.')]));
  byId('service-list').replaceChildren(...data.services.filter(item => item.visible).map(item => card(item, element('li'))));
  const projects = data.projects.filter(item => item.visible).map(item => card(item, element('li')));
  byId('project-list').replaceChildren(...projects);
  byId('trabajos').hidden = byId('projects-link').hidden = !projects.length;
  schedule = data.hours;
  renderHours();

  byId('phone').textContent = data.phone;
  byId('urgent').textContent = data.urgent;
  document.querySelectorAll('a[href^="https://wa.me/"]:not(#urgent, #product-whatsapp)').forEach(link => {
    link.href = link.classList.contains('whatsapp') ? whatsapp + '?text=' + encodeURIComponent(data.message) : whatsapp;
  });
  byId('urgent').href = 'https://wa.me/' + data.urgent.replace(/\D/g, '');
  const email = byId('email');
  email.textContent = data.email;
  email.href = 'mailto:' + data.email;
  const secondary = byId('other-email');
  secondary.hidden = !data.otherEmail;
  secondary.textContent = data.otherEmail;
  secondary.href = 'mailto:' + data.otherEmail;
  updateFloatingContact();
  return data.showWelcome;
}

if (render()) showWelcome(byId('welcome'), document.querySelector('.hero-image').src, document.querySelector('.brand img').src);
tickHours();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderHours();
});
watchContent(render);
window.addEventListener('scroll', updateFloatingContact, { passive: true });
window.addEventListener('resize', updateFloatingContact, { passive: true });
