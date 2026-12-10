(() => {
  'use strict';
  const auth=window.cvstudioSupabase?.auth;
  const request=document.getElementById('recoveryRequest');
  const passwordForm=document.getElementById('recoveryPassword');
  const heading=document.getElementById('recoveryTitle');
  const intro=document.getElementById('recoveryIntro');
  const message=document.getElementById('recoveryMessage');
  const canonical='https://cvstudio.com.ar/centro-operaciones-prueba/recuperar/';
  const invalidLink='El enlace venció, ya se usó o no es válido. Solicitá uno nuevo.';
  const say=text=>{message.textContent=text;};
  window.CVStudioPasswordFields.enhance(passwordForm);

  request.addEventListener('submit',async event=>{
    event.preventDefault();
    const submit=request.querySelector('button[type=submit]');
    if(submit.disabled)return;
    submit.disabled=true;
    const email=request.elements.namedItem('email');
    say('Procesando la solicitud…');
    try{
      await auth.resetPasswordForEmail(email.value.trim(),{redirectTo:canonical});
    }catch{
      // The public response is identical for registered and unregistered addresses.
    }finally{
      email.value='';
      say('Si el correo está registrado, vas a recibir un enlace de recuperación. Revisá también la carpeta de correo no deseado. Si no llega, esperá unos minutos antes de reintentar.');
      submit.disabled=false;
    }
  });

  passwordForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const submit=passwordForm.querySelector('button[type=submit]');
    if(submit.disabled)return;
    const password=passwordForm.elements.namedItem('password');
    const confirmation=passwordForm.elements.namedItem('confirm');
    if(password.value!==confirmation.value){
      say('Las contraseñas no coinciden.');
      confirmation.focus();
      return;
    }
    submit.disabled=true;
    say('Guardando la nueva contraseña…');
    try{
      const {error}=await auth.updateUser({password:password.value,data:{must_change_password:false}});
      if(error){
        if(error.status===401||error.code==='session_not_found'){
          passwordForm.hidden=true;
          request.hidden=false;
          say(invalidLink);
        }else if(error.code==='same_password'){
          say('Elegí una contraseña diferente de la actual.');
        }else if(error.code==='weak_password'){
          say('Elegí una contraseña más fuerte. Usá una combinación larga y difícil de adivinar.');
        }else{
          say('No se pudo guardar la contraseña. Volvé a intentar.');
        }
        return;
      }
      passwordForm.hidden=true;
      heading.textContent='Contraseña actualizada';
      intro.textContent='Ya podés ingresar al Centro de Operaciones con tu nueva contraseña.';
      say('');
      await auth.signOut({scope:'local'}).catch(()=>{});
    }catch{
      say('No se pudo guardar la contraseña. Revisá tu conexión y volvé a intentar.');
    }finally{
      passwordForm.reset();
      submit.disabled=false;
    }
  });

  async function initialize(){
    const fragment=new URLSearchParams(location.hash.slice(1));
    const query=new URLSearchParams(location.search);
    const hasCallback=fragment.has('type')||fragment.has('error')||query.has('error');
    if(hasCallback)history.replaceState(null,'',location.pathname);
    if(!auth){say('No se pudo cargar el servicio de acceso. Recargá la página para reintentar.');return;}
    if(!hasCallback){request.hidden=false;say('');return;}
    try{
      const access=fragment.get('access_token');
      const refresh=fragment.get('refresh_token');
      if(fragment.get('type')!=='recovery'||!access||!refresh)throw new Error();
      const {error}=await auth.setSession({access_token:access,refresh_token:refresh});
      if(error)throw error;
      const verified=await auth.getUser();
      if(verified.error||!verified.data.user)throw new Error();
      heading.textContent='Elegí tu nueva contraseña';
      intro.textContent='Usá al menos 10 caracteres y repetí la contraseña para confirmarla.';
      passwordForm.hidden=false;
      say('');
    }catch{
      request.hidden=false;
      say(invalidLink);
    }
  }
  initialize();
})();
