import {config} from '../config.js';

const token=new URLSearchParams(location.hash.slice(1)).get('token_hash');
history.replaceState(null,'',location.pathname);
const form=document.querySelector('#recovery-form');
const status=document.querySelector('#status');
const title=document.querySelector('#recovery-title');
const retry=document.querySelector('#retry-recovery');
const invalid='Este enlace venció, ya fue usado o es inválido. Pedí uno nuevo desde el ingreso.';
const feedback=(message,error=false)=>{
  status.hidden=false;
  status.textContent=message;
  status.classList.toggle('error',error);
};

if(!token || !/^[a-z0-9_-]{20,160}$/i.test(token)){
  title.textContent='Enlace de recuperación inválido';
  retry.hidden=false;
  feedback(invalid,true);
}else{
  // The password-reset session exists only in this page and cannot replace a portal session.
  const auth=window.supabase.createClient(config.url,config.publishableKey,{
    auth:{storageKey:'fede-fit-recovery',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
  }).auth;
  let verified=false;
  form.hidden=false;
  for(const button of form.querySelectorAll('[data-password-toggle]'))button.onclick=()=>{
    const input=document.getElementById(button.dataset.passwordToggle);
    const visible=input.type==='password';
    input.type=visible?'text':'password';
    button.setAttribute('aria-pressed',String(visible));
    button.textContent=visible?'Ocultar':'Mostrar';
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    const {password,confirmation}=Object.fromEntries(new FormData(form));
    if(password!==confirmation){feedback('Las contraseñas no coinciden.',true);return;}
    if(Array.from(password).length<12 || new TextEncoder().encode(password).length>72){
      feedback('Elegí una contraseña de al menos 12 caracteres y hasta 72 bytes.',true);return;
    }
    const button=event.submitter;
    button.disabled=true;
    try{
      if(!verified){
        const {data,error}=await auth.verifyOtp({type:'recovery',token_hash:token});
        if(error?.name==='AuthRetryableFetchError'){feedback('No pudimos conectar. Volvé a intentar.',true);return;}
        if(error || !data.session){form.hidden=true;retry.hidden=false;feedback(invalid,true);return;}
        verified=true;
      }
      const {error}=await auth.updateUser({password});
      if(error){
        feedback(error.code==='same_password'?'Elegí una contraseña distinta de la anterior.':
          'No pudimos guardar esa contraseña. Probá una nueva o pedí otro enlace.',true);
        return;
      }
      await auth.signOut({scope:'global'});
      form.reset();
      form.hidden=true;
      title.textContent='Contraseña actualizada';
      title.focus();
      feedback('Ya podés ingresar con tu nueva contraseña.');
    }catch{feedback('No pudimos terminar el cambio. Volvé a intentar.',true);}
    finally{button.disabled=false;}
  };
}
