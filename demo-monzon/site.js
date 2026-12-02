import { days, imageUrl, readContent, socialUrl, watchContent } from './content.js';

const byId = id => document.getElementById(id);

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

function render() {
  const data = readContent();
  const root = document.documentElement;
  if (/^#[a-f0-9]{6}$/i.test(data.red)) root.style.setProperty('--red', data.red);
  if (/^#[a-f0-9]{6}$/i.test(data.graphite)) root.style.setProperty('--graphite', data.graphite);
  byId('hero-title').replaceChildren(document.createTextNode(data.heroLead + ' '), element('span', data.heroHighlight));
  document.querySelector('.hero-description').textContent = data.heroDescription;
  document.querySelector('.hero-image').src = imageUrl(data.heroImage) || 'assets/portada.webp';
  document.querySelectorAll('.brand img').forEach(image => { image.src = imageUrl(data.logo) || 'assets/logo.webp'; });
  document.querySelector('.about img').src = imageUrl(data.aboutImage) || 'assets/taller.webp';
  document.querySelector('.about h2').textContent = data.aboutTitle;
  byId('about-text').textContent = data.aboutText;
  byId('location').textContent = data.location;
  for (const id of ['facebook', 'instagram']) {
    const link = socialUrl(data[id]);
    if (link) byId(id).href = link;
  }
  byId('product-list').replaceChildren(...data.products.filter(item => item.visible).map(item => card(item, 'product')));
  byId('service-list').replaceChildren(...data.services.filter(item => item.visible).map(item => card(item, 'service')));
  byId('hours-list').replaceChildren(...days.flatMap((day, index) => [element('dt', day), element('dd', data.hours[index])]));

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
watchContent(render);
