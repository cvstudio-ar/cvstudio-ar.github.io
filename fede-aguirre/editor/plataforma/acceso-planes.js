import { commercialCards, readPublicCommerce } from './commerce.js?v=planes3';
import { esc } from './api.js';

const studentPath = document.documentElement.dataset.space === 'student' ? '' : '../alumno/';

function planBenefits(plans) {
  const benefits = plans.map(plan => {
    const names = plan.services.filter(text => typeof text === 'string').map(text => text.trim()).filter(Boolean);
    return new Map(names.map(name => [name.toLocaleLowerCase('es'), name]));
  });
  const shared = new Map([...benefits[0]].filter(([key]) => benefits.every(list => list.has(key))));
  const checklist = values => '<ul>'+[...values].map(text =>
    '<li><span aria-hidden="true">✓</span>'+esc(text)+'</li>').join('')+'</ul>';
  const sharedSection = shared.size ? '<section><h3>Todos los planes incluyen</h3>'+checklist(shared.values())+'</section>' : '';
  const extras = plans.map((plan,index) => {
    const exclusive = [...benefits[index]].filter(([key]) => !shared.has(key)).map(([,text]) => text);
    return exclusive.length ? '<section><h3>Beneficios de '+esc(plan.name)+'</h3>'+checklist(exclusive)+'</section>' : '';
  }).join('');
  return sharedSection || extras ? '<div class="access-plan-benefits">'+sharedSection+extras+'</div>' : '';
}

function renderPlans(plans) {
  if (!plans.length) return '<p>No hay planes disponibles en este momento.</p>';
  const cards = commercialCards(plans, plan =>
    `<a class="action primary" data-select-plan href="${studentPath}#plan-${encodeURIComponent(plan.offer_id)}">Seleccionar plan</a>`, { compact: true });
  return '<div class="commerce-grid access-plans-cards">'+cards+'</div>'+planBenefits(plans);
}

document.body.insertAdjacentHTML('beforeend', `
  <div class="access-polea-middle" aria-hidden="true"></div>
  <div class="access-polea-end" aria-hidden="true"></div>
  <button class="access-plans-trigger" type="button" aria-haspopup="dialog" aria-controls="access-plans">
    PLANES <span aria-hidden="true">↗</span>
  </button>
  <dialog class="access-plans" id="access-plans" aria-labelledby="access-plans-title">
    <header>
      <h2 id="access-plans-title" tabindex="-1">Planes de entrenamiento</h2>
      <button type="button" data-close-plans aria-label="Cerrar planes">×</button>
    </header>
    <div class="access-plans-content"></div>
    <button class="access-plans-back" type="button" data-close-plans>Volver al ingreso</button>
  </dialog>`);

const stage = document.body;
const login = document.querySelector('#app');
const trigger = document.querySelector('.access-plans-trigger');
const dialog = document.querySelector('#access-plans');
const title = document.querySelector('#access-plans-title');
const content = dialog.querySelector('.access-plans-content');
let loginScroll = 0;
let catalogRequest = 0;

function restoreLogin() {
  delete stage.dataset.accessView;
  login.inert = false;
}

trigger.addEventListener('click', async () => {
  if (stage.dataset.accessView) return;
  const request = ++catalogRequest;
  content.innerHTML = '<p role="status">Cargando planes…</p>';
  const available = readPublicCommerce().then(renderPlans).catch(() =>
    '<p role="status">No pudimos cargar los planes. Volvé a abrir la sección para reintentar.</p>');
  loginScroll = window.scrollY;
  window.scrollTo({ top: 0, behavior: 'instant' });
  login.inert = true;
  stage.dataset.accessView = 'pull';
  const exit = login.getAnimations().find(animation => animation.animationName === 'access-login-pull');
  if (exit) await exit.finished.catch(() => {});
  if (!login.querySelector('#privateLogin')) {
    restoreLogin();
    return;
  }
  stage.dataset.accessView = 'plans';
  dialog.scrollTop = 0;
  dialog.showModal();
  title.focus({ preventScroll: true });
  const result = await available;
  if (dialog.open && request === catalogRequest) content.innerHTML = result;
});
for (const button of dialog.querySelectorAll('[data-close-plans]')) {
  button.addEventListener('click', () => dialog.close());
}
let goToLogin = false;
dialog.addEventListener('click', event => {
  if (!studentPath && event.target.closest('[data-select-plan]')) {
    goToLogin = true;
    dialog.close();
  }
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener('close', () => {
  restoreLogin();
  if (goToLogin) {
    goToLogin = false;
    document.querySelector('#privateLogin [name="email"]')?.focus();
  } else {
    trigger.focus({ preventScroll: true });
    window.scrollTo({ top: loginScroll, behavior: 'instant' });
  }
});
