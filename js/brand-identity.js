/* Identidad institucional compartida por el sitio y sus documentos. */
(() => {
  'use strict';

  // Completar la resolución oficial solo después de verificarla y autorizar su publicación.
  const registration = null; // { resolutionNumber: '…', grantedOn: 'AAAA-MM-DD' }
  const previewOfGrantedIdentity = false;

  function resolveIdentity(preview = false) {
    const name = 'CVStudio Argentina';
    const registered = preview || Boolean(
      registration && typeof registration.resolutionNumber === 'string' &&
      registration.resolutionNumber.trim() && /^\d{4}-\d{2}-\d{2}$/.test(registration.grantedOn)
    );
    const displayName = name + (registered ? '®' : '');
    return Object.freeze({
      name,
      displayName,
      registered,
      website: 'https://cvstudio.com.ar/',
      act: '4841169',
      classLabel: 'Clase 42 — Desarrollo web, software y soluciones tecnológicas.',
      officeLabel: 'Instituto Nacional de la Propiedad Industrial — INPI.',
      registeredLabel: 'Marca registrada en Argentina.',
      lookup: 'https://portaltramites.inpi.gob.ar/MarcasConsultas/Busqueda',
      signatureLead: 'Diseño y desarrollo tecnológico por',
    });
  }

  function brandText(text, identity) {
    return text.replace(/\bCVStudio\b(?!\.[a-z]+\b)(?: Argentina\b)?®?/g, identity.displayName);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { resolveIdentity, brandText };
  }
  if (typeof document === 'undefined') return;

  const identity = resolveIdentity(previewOfGrantedIdentity);

  function renderName(element) {
    element.textContent = identity.name;
    if (!identity.registered) return;
    const symbol = document.createElement('sup');
    symbol.className = 'brand-registration';
    symbol.textContent = '®';
    element.append(symbol);
  }

  window.CVStudioBrand = Object.freeze({ ...identity, renderName });

  function renderIdentity() {
    document.querySelectorAll('[data-brand-name]').forEach(renderName);
    document.querySelectorAll('[data-brand-registered]').forEach(element => {
      element.hidden = !identity.registered;
    });
    document.querySelectorAll('[data-brand-mark]').forEach(element => {
      element.textContent = identity.registered ? '®' : '';
    });
    document.querySelectorAll('[data-brand-label]').forEach(element => {
      element.textContent = !identity.registered && element.hasAttribute('data-brand-registered')
        ? ''
        : identity[element.dataset.brandLabel];
    });
    document.querySelectorAll('[data-brand-link]').forEach(link => {
      link.href = identity[link.dataset.brandLink];
    });
    document.querySelectorAll('[data-brand-access]').forEach(element => {
      element.setAttribute('aria-label', `Acceder a ${identity.displayName}`);
    });
    document.querySelectorAll('[data-brand-title]').forEach(element => {
      element.textContent = brandText(element.textContent, identity);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderIdentity, { once: true });
  else renderIdentity();
})();
