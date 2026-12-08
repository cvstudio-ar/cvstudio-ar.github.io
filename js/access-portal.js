(() => {
  'use strict';

  const modal = document.getElementById('cvstudio-access-dialog');
  if (!modal) return;

  const panel = modal.querySelector('.cv-access-panel');
  const options = modal.querySelector('.cv-access-options');
  const form = document.getElementById('collaboratorLogin');
  const message = document.getElementById('accessMessage');
  const submit = form.querySelector('[type="submit"]');
  const params = new URLSearchParams(location.search);
  const returnMessages = {
    inactive: 'La sesión venció por inactividad. Volvé a ingresar.',
    signed_out: 'Cerraste tu sesión correctamente.',
    session: 'No se pudo verificar la sesión anterior. Volvé a ingresar.',
    expired: 'La sesión venció. Volvé a ingresar.',
    profile_missing: 'La cuenta no tiene un perfil habilitado para el Centro de Operaciones.'
  };

  function open() {
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function showLogin(text = '') {
    panel.classList.add('is-login');
    options.hidden = true;
    form.hidden = false;
    message.textContent = text;
    form.elements.email.focus();
  }

  function showOptions() {
    panel.classList.remove('is-login');
    form.hidden = true;
    options.hidden = false;
    message.textContent = '';
  }

  function close() {
    modal.hidden = true;
    document.body.style.overflow = '';
    showOptions();
  }

  function explain(error) {
    if (error?.code === 'invalid_credentials' || (error?.status === 400 && /^Invalid login credentials\.?$/i.test(error.message || ''))) {
      return 'El correo o la contraseña no son correctos.';
    }
    if (error?.code === 'email_not_confirmed') return 'El correo de la cuenta todavía no está confirmado.';
    if (error?.status === 429) return 'Hubo demasiados intentos. Esperá unos minutos antes de volver a probar.';
    return 'No se pudo conectar con el servicio de acceso. Revisá tu conexión y volvé a intentar.';
  }

  document.getElementById('cvstudioAccessOpen')?.addEventListener('click', () => {
    open();
    document.getElementById('cvAccessTitle')?.focus();
  });
  modal.querySelectorAll('[data-access-close]').forEach(el => el.addEventListener('click', close));
  document.getElementById('collaboratorAccess').addEventListener('click', () => showLogin());
  document.getElementById('accessBack').addEventListener('click', showOptions);
  document.getElementById('clientAccess').addEventListener('click', () => { location.href = '/clientes/'; });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) close();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const client = window.cvstudioSupabase;
    if (!client) {
      message.textContent = 'No se pudo cargar la conexión segura. Recargá la página y volvé a intentar.';
      return;
    }
    submit.disabled = true;
    message.textContent = 'Verificando credenciales…';
    let redirecting = false;
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: form.elements.email.value.trim(),
        password: form.elements.password.value
      });
      if (error) {
        message.textContent = explain(error);
        return;
      }
      message.textContent = 'Preparando la sesión del Centro de Operaciones…';
      const saved = await client.auth.getSession();
      if (!data.session || saved.error || saved.data.session?.user?.id !== data.session.user?.id) {
        message.textContent = 'La cuenta se verificó, pero no se pudo recuperar la sesión. Volvé a intentar.';
        return;
      }
      form.elements.password.value = '';
      redirecting = true;
      location.assign('/centro-operaciones-prueba/#inicio');
    } catch (error) {
      message.textContent = explain(error);
    } finally {
      if (!redirecting) submit.disabled = false;
    }
  });

  if (params.get('access') === 'collaborator') {
    open();
    const result = params.get('status') || params.get('error');
    showLogin(Object.hasOwn(returnMessages, result) ? returnMessages[result] : '');
  }
})();
