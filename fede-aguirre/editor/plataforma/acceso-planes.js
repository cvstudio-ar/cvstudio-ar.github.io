import { commercialCards } from './commerce.js?v=planes2';

const services = [
  'Entrenamiento personalizado', 'Seguimiento diario', 'Planificación alimentaria orientativa',
  'Control de progresos', 'Asesoramiento en suplementación', 'Acompañamiento', 'Acceso a la plataforma privada',
];
const plans = [
  { name: 'Mensual', months: 1, total: 89900 },
  { name: 'Trimestral', months: 3, total: 239900 },
  { name: 'Semestral', months: 6, total: 380000 },
].map(plan => ({ ...plan, list_price: plan.total, description: 'Entrenamiento y seguimiento personalizado.', services }));
const studentPath = document.documentElement.dataset.space === 'student' ? '' : '../alumno/';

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
    <div class="commerce-grid access-plans-cards">
      ${commercialCards(plans, plan => `<a class="action primary" data-select-plan href="${studentPath}#planes-${plan.months}">Seleccionar plan</a>`)}
    </div>
    <button class="access-plans-back" type="button" data-close-plans>Volver al ingreso</button>
  </dialog>`);

const stage = document.body;
const login = document.querySelector('#app');
const trigger = document.querySelector('.access-plans-trigger');
const dialog = document.querySelector('#access-plans');
const title = document.querySelector('#access-plans-title');
let loginScroll = 0;

function restoreLogin() {
  delete stage.dataset.accessView;
  login.inert = false;
}

trigger.addEventListener('click', async () => {
  if (stage.dataset.accessView) return;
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
