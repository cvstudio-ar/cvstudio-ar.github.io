(() => {
  'use strict';

  const trigger = document.getElementById('professional-services-trigger');
  const panel = document.getElementById('servicios-profesionales');
  if (!trigger || !panel) return;

  const summary = panel.querySelector('summary');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let restoreFocus = false;
  panel.dataset.enhanced = '';

  function syncTrigger() {
    trigger.setAttribute('aria-expanded', String(panel.open));
    if (!panel.open && (restoreFocus || panel.contains(document.activeElement))) {
      restoreFocus = false;
      trigger.focus({ preventScroll: true });
      trigger.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }

  trigger.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    panel.open = !panel.open;
    syncTrigger();
    if (panel.open) {
      summary.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    }
  });
  summary.addEventListener('click', () => { restoreFocus = panel.open; });
  panel.addEventListener('toggle', syncTrigger);

  // A direct link to the panel still opens the six services.
  if (location.hash === '#servicios-profesionales') panel.open = true;
  syncTrigger();
})();
