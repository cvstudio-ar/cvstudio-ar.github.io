const plans = [
  { name: 'Mensual', duration: '1 mes' },
  { name: 'Trimestral', duration: '3 meses' },
  { name: 'Semestral', duration: '6 meses' },
];

document.body.insertAdjacentHTML('beforeend', `
  <div class="access-polea-end" aria-hidden="true"></div>
  <button class="access-plans-trigger" type="button" aria-haspopup="dialog" aria-controls="access-plans">
    PLANES <span aria-hidden="true">↗</span>
  </button>
  <dialog class="access-plans" id="access-plans" aria-labelledby="access-plans-title">
    <div class="access-plans-sheet">
      <header>
        <h2 id="access-plans-title" tabindex="-1">Planes de entrenamiento</h2>
        <button type="button" data-close-plans aria-label="Cerrar planes">×</button>
      </header>
      <ul class="access-plans-list">
        ${plans.map(({ name, duration }) => `<li><h3>${name}</h3><span>${duration}</span></li>`).join('')}
      </ul>
      <button class="access-plans-back" type="button" data-close-plans>Volver al ingreso</button>
    </div>
  </dialog>`);

const trigger = document.querySelector('.access-plans-trigger');
const dialog = document.querySelector('#access-plans');
const title = document.querySelector('#access-plans-title');

trigger.addEventListener('click', () => {
  dialog.showModal();
  title.focus({ preventScroll: true });
});
for (const button of dialog.querySelectorAll('[data-close-plans]')) {
  button.addEventListener('click', () => dialog.close());
}
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener('close', () => trigger.focus({ preventScroll: true }));
