(() => {
  'use strict';
  function enhance(form) {
    for (const field of form.querySelectorAll('[data-password-field]')) {
      const input=field.querySelector('input');
      const toggle=document.createElement('button');
      toggle.type='button';
      toggle.className='ops-password-toggle';
      toggle.setAttribute('aria-controls',input.id);
      toggle.setAttribute('aria-label','Mostrar '+field.querySelector('label').textContent.toLowerCase());
      toggle.setAttribute('aria-pressed','false');
      toggle.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/><path class="ops-eye-slash" d="m3 3 18 18"/></svg>';
      const control=document.createElement('div');
      control.className='ops-password-control';
      field.append(control);
      control.append(input,toggle);
      toggle.addEventListener('click',()=>{
        const show=input.type==='password';
        input.type=show?'text':'password';
        toggle.setAttribute('aria-pressed',String(show));
        toggle.setAttribute('aria-label',(show?'Ocultar ':'Mostrar ')+field.querySelector('label').textContent.toLowerCase());
      });
    }
  }
  window.CVStudioPasswordFields={enhance};
})();
