(() => {
  const official = 'https://fedeaguirrefit.com.ar';
  const base = '/fede-aguirre/editor/plataforma/';
  const current = new URL(location.href);
  const fragment = new URLSearchParams(current.hash.slice(1));
  const route = current.pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/');
  const destination = new URL('/', official);
  const tokenHash = fragment.get('token_hash') || current.searchParams.get('token_hash');
  const type = fragment.get('type') || current.searchParams.get('type');
  const inviteToken = fragment.get('invitacion') || current.searchParams.get('invitacion');
  const section = current.searchParams.get('aviso');
  const sections = new Set(['training', 'nutrition', 'supplements', 'calendar', 'progress',
    'questionnaires', 'commerce', 'messages', 'notifications', 'support']);
  let requiresNewRecovery = false;

  if (/^[a-f0-9]{64}$/.test(inviteToken || '')) {
    destination.pathname = base + 'invitacion/';
    destination.hash = new URLSearchParams({ invitacion: inviteToken }).toString();
  } else if (route === base + 'recuperar/' || type === 'recovery') {
    if (/^[a-z0-9_-]{20,160}$/i.test(tokenHash || '')) {
      destination.pathname = base + 'recuperar/';
      destination.hash = new URLSearchParams({ token_hash: tokenHash }).toString();
    } else {
      destination.searchParams.set('recuperar', '1');
      requiresNewRecovery = Boolean(current.hash || current.search);
    }
  } else if (route === base + 'confirmar/' && /^[a-z0-9_-]{20,160}$/i.test(tokenHash || '')) {
    destination.pathname = base + 'confirmar/';
    destination.hash = new URLSearchParams({ token_hash: tokenHash }).toString();
  } else if (sections.has(section) && ['alumno/', 'entrenador/'].some(area => route === base + area)) {
    destination.pathname = route;
    destination.searchParams.set('aviso', section);
  } else if (current.searchParams.get('recuperar') === '1') {
    destination.searchParams.set('recuperar', '1');
  } else if (/^#(?:entrenamiento|planes-[136]|plan-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(current.hash)) {
    destination.hash = current.hash.toLowerCase();
  }

  // Drop only the legacy portal's local session. The independent domain has its own storage.
  for (const storage of ['sessionStorage', 'localStorage']) {
    try { window[storage].removeItem('fede-fit-private-auth-v1'); } catch {}
  }

  const button = document.querySelector('#fit-new-platform');
  if (!button) {
    // A browser may still have the previous HTML cached while loading the updated entry script.
    location.replace(destination.href);
    return;
  }
  button.href = destination.href;
  document.querySelector('#fit-recovery-message').hidden = !requiresNewRecovery;
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) {
    document.querySelector('#fit-install-help').open = true;
  }
  const count = document.querySelector('#fit-countdown');
  const deadline = Date.now() + 5000;
  const go = () => location.replace(destination.href);
  const ticker = setInterval(() => {
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    count.textContent = seconds;
    if (!seconds) {
      clearInterval(ticker);
      go();
    }
  }, 100);
  button.addEventListener('click', event => {
    if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    clearInterval(ticker);
    go();
  });
})();
