import { days, defaultAboutImage, imageUrl, readContent, socialUrl, watchContent } from './content.js?v=2';
import { getCommercialHours } from './hours.js';
import { showWelcome } from './welcome.js';

const byId = id => document.getElementById(id);
let schedule;
let lastHoursView;

function element(tag, value) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  return node;
}

function card(item, kind) {
  const container = element(kind === 'product' ? 'article' : 'li');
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
  text.append(element('h3', item.title), element('p', item.description));
  container.append(text);
  return container;
}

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

function render() {
  const data = readContent();
  const root = document.documentElement;
  if (/^#[a-f0-9]{6}$/i.test(data.red)) root.style.setProperty('--red', data.red);
  if (/^#[a-f0-9]{6}$/i.test(data.graphite)) root.style.setProperty('--graphite', data.graphite);
  byId('hero-lead').textContent = data.heroLead;
  byId('hero-highlight').textContent = data.heroHighlight;
  document.querySelector('.hero-description').textContent = data.heroDescription;
  document.querySelector('.hero-image').src = imageUrl(data.heroImage) || 'assets/portada.webp';
  document.querySelectorAll('.brand img').forEach(image => { image.src = imageUrl(data.logo) || 'assets/logo.webp'; });
  const aboutImage = document.querySelector('.about img');
  const aboutSource = imageUrl(data.aboutImage) || defaultAboutImage;
  aboutImage.src = aboutSource;
  aboutImage.classList.toggle('about-cutout', aboutSource === defaultAboutImage);
  document.querySelector('.about h2').textContent = data.aboutTitle;
  byId('about-text').textContent = data.aboutText;
  byId('location').textContent = data.location;
  for (const id of ['facebook', 'instagram']) {
    const link = socialUrl(data[id]);
    if (link) byId(id).href = link;
  }
  byId('product-list').replaceChildren(...data.products.filter(item => item.visible).map(item => card(item, 'product')));
  byId('service-list').replaceChildren(...data.services.filter(item => item.visible).map(item => card(item, 'service')));
  schedule = data.hours;
  renderHours();

  byId('phone').textContent = data.phone;
  byId('urgent').textContent = data.urgent;
  const whatsapp = 'https://wa.me/' + data.phone.replace(/\D/g, '');
  document.querySelectorAll('a[href^="https://wa.me/"]:not(#urgent)').forEach(link => {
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
}

render();
showWelcome(byId('welcome'), document.querySelector('.hero-image').src, document.querySelector('.brand img').src);
tickHours();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderHours();
});
watchContent(render);
