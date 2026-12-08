/* Identidad institucional compartida por el sitio y sus documentos. */
(() => {
  'use strict';

  // Activar solo después de verificar la concesión y autorizar el uso público del símbolo.
  const publishRegisteredMark = false;
  const previewOfGrantedIdentity = false;

  function resolveIdentity(preview = false) {
    const name = 'CVStudio Argentina';
    const registered = preview || publishRegisteredMark;
    const displayName = name + (registered ? '®' : '');
    return Object.freeze({
      name,
      displayName,
      registered,
      website: 'https://cvstudio.com.ar/',
      registeredLabel: 'Marca registrada en Argentina.',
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
