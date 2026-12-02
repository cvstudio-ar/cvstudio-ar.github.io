import {db,run,esc,formValues,routes} from './api.js';
import {config} from './config.js';
import {passwordToggle,staffAction} from './usuarios.js';
import {readCommerce,selectOffer,studentCommerce} from './commerce.js?v=planes2';
import {mountInitialPhotos} from './initial-photos.js?v=1';

const POST_AUTH='fede-fit-invitation';
const RECOVERY_DELAY=60_000;
let recoveryRequestedAt=0;
export function invitationToken() {
  const token=new URLSearchParams(location.hash.slice(1)).get('invitacion');
  if(token && /^[a-f0-9]{64}$/.test(token)){
    sessionStorage.setItem(POST_AUTH,token);
    history.replaceState(null,'',location.pathname+location.search);
  }
  return sessionStorage.getItem(POST_AUTH);
}
export function authScreen(host, space, token, feedback, refresh) {
  const staff=space==='coach'||space==='admin';
  const heading=space==='invite'?'Ingresá para completar tu cuestionario':
    space==='admin'?'Administración de FEDE FIT':staff?'Espacio del entrenador':'Tu espacio de entrenamiento';
  host.innerHTML='<section class="panel narrow"><h1>'+heading+'</h1>'+
    '<form id="privateLogin"><label><span>'+(staff?'Usuario o correo electrónico':'Correo electrónico')+
      '</span><input name="email" type="'+(staff?'text':'email')+'" autocomplete="'+(staff?'username':'email')+'" required maxlength="254"></label>'+
    '<label for="fitLoginPassword"><span>Contraseña</span></label>'+
    '<div class="password-field"><input id="fitLoginPassword" name="password" type="password" minlength="8" maxlength="72" autocomplete="current-password">'+
    '<button type="button" data-password-toggle="fitLoginPassword" aria-controls="fitLoginPassword" aria-pressed="false">Mostrar</button></div>'+
    '<button class="recovery-link" type="button" data-recovery>¿Olvidaste tu contraseña?</button>'+
    '<div class="actions"><button class="primary" type="submit" value="login">Ingresar</button>'+
    (space==='invite'&&token?'<button type="submit" value="signup">Crear cuenta</button>':'')+'</div></form>'+
    (space==='invite'?'<p class="muted">Usá el correo indicado por tu entrenador.</p>':'')+'</section>';
  passwordToggle(host);
  const openRecovery=()=>{
    const email=host.querySelector('[name="email"]').value;
    recoveryScreen(host,email,feedback,refresh);
  };
  host.querySelector('[data-recovery]').onclick=openRecovery;
  const route=new URL(location.href);
  if(route.searchParams.has('recuperar')){
    route.searchParams.delete('recuperar');
    history.replaceState(null,'',route);
    openRecovery();return;
  }
  host.querySelector('form').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.target,values=formValues(form),action=event.submitter.value;
    event.submitter.disabled=true;
    try {
      if(!form.elements.email.reportValidity())return;
      if(!values.password) throw new Error('Ingresá una contraseña.');
      if(action==='signup'){
        if(values.password.length<12)throw new Error('Elegí una contraseña de al menos 12 caracteres.');
        const {data,error}=await db.functions.invoke('fit-activate',{body:{token,email:values.email,password:values.password}});
        if(error){
          const response=error.context;
          const message=response instanceof Response?(await response.json().catch(()=>null))?.error:null;
          throw new Error(message || 'No se pudo activar la cuenta.');
        }
        if(!data?.ok)throw new Error('No se pudo activar la cuenta.');
      }
      const username=values.email.trim().toLowerCase();
      if(staff&&!username.includes('@')){
        const session=await staffAction({action:'login',username,password:values.password});
        await run(db.auth.setSession(session));
      }else{
        const {error}=await db.auth.signInWithPassword({email:username,password:values.password});
        if(error)throw new Error(error.status===429?'Demasiados intentos. Esperá un momento y volvé a intentar.':
          error.code==='user_banned'?'El acceso está desactivado.':'Usuario o contraseña incorrectos.');
      }
      await refresh();
    }catch(error){feedback(error.message,true);}
    finally{event.submitter.disabled=false;}
  });
}
function recoveryScreen(host,email,feedback,refresh){
  if(!config.emailRecovery){
    host.innerHTML='<section class="panel narrow access-recovery"><h1 tabindex="-1">Recuperar contraseña</h1>'+
      '<p>El envío automático por correo todavía no está habilitado. Si sos alumno, pedile a tu entrenador que gestione el restablecimiento. Si sos entrenador, contactá al administrador.</p>'+
      '<button type="button" data-back>Volver al ingreso</button></section>';
    host.querySelector('[data-back]').onclick=()=>refresh();
    host.querySelector('h1').focus();
    return;
  }
  host.innerHTML='<section class="panel narrow access-recovery"><h1 tabindex="-1">Recuperar contraseña</h1>'+
    '<p>Ingresá el correo asociado a tu cuenta para solicitar un enlace.</p>'+
    '<form id="privateRecovery"><label><span>Correo electrónico</span><input name="email" type="email" autocomplete="email" required maxlength="254"></label>'+
    '<div class="actions"><button class="primary" type="submit">Enviar enlace</button>'+
    '<button type="button" data-back>Volver al ingreso</button></div></form></section>';
  const form=host.querySelector('form');
  if(email.includes('@'))form.elements.email.value=email;
  host.querySelector('h1').focus();
  form.querySelector('[data-back]').onclick=()=>refresh();
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!form.elements.email.reportValidity())return;
    if(Date.now()-recoveryRequestedAt<RECOVERY_DELAY){
      feedback('Esperá un minuto antes de pedir otro enlace.',true);return;
    }
    const button=event.submitter;
    button.disabled=true;
    try{
      recoveryRequestedAt=Date.now();
      const {error}=await db.auth.resetPasswordForEmail(form.elements.email.value.trim().toLowerCase(),{redirectTo:routes.recovery.href});
      if(error?.status===0||error?.name==='AuthRetryableFetchError'){
        feedback('No pudimos conectar. Volvé a intentar en unos minutos.',true);return;
      }
      feedback('Si el correo está registrado, vas a recibir un enlace. Revisá también el correo no deseado.');
    }catch{feedback('No pudimos conectar. Volvé a intentar en unos minutos.',true);}
    finally{button.disabled=false;}
  };
}
const sections=[
  ['personal','Datos personales y contacto',[
    ['name','Nombre y apellido','text',true],['phone','Teléfono de contacto','tel'],['model','Modelo visual para las fichas','model'],['age','Edad (opcional)','number']]],
  ['goals','Objetivos, experiencia y disponibilidad',[
    ['goal','Objetivo de entrenamiento','textarea'],['experience','Experiencia previa','textarea'],['availability','Días y horarios disponibles','textarea']]],
  ['evaluation','Evaluación inicial (opcional)',[
    ['height','Estatura en cm','number'],['weight','Peso en kg','number'],['waist','Cintura en cm','number'],['limitations','Limitaciones o adaptaciones que quieras informar','textarea']]],
  ['habits','Hábitos y descanso (opcional)',[
    ['food','Hábitos alimentarios','textarea'],['sleep','Descanso','textarea'],['supplements','Suplementación actual indicada','textarea']]]
];
export const questionLabels=Object.fromEntries(sections.flatMap(([,title,fields])=>fields.map(([id,label])=>[id,label])));
function prompt([id,label,type,required]) {
  const attrs=' name="'+id+'"'+(required?' required':'');
  const input=type==='model'?'<select'+attrs+'><option value="masculino">Masculino</option><option value="femenino">Femenino</option></select>':
    type==='textarea'?'<textarea'+attrs+' maxlength="1800"></textarea>':
    '<input'+attrs+' type="'+type+'" '+(type==='number'?'min="0" max="350" step=".1"':'maxlength="'+(id==='name'?100:id==='phone'?32:180)+'"')+'>';
  return '<label><span>'+esc(label)+'</span>'+input+'</label>';
}
export async function inviteScreen(host,user,token,feedback){
  if(!token){
    host.innerHTML='<section class="panel narrow"><h1>Cuestionario inicial</h1><p>Abrí el enlace individual que recibiste por WhatsApp.</p><a href="'+routes.student.href+'">Ir a mi espacio</a></section>';return;
  }
  const intake=await run(db.rpc('fit_initial_intake_state',{p_token:token}));
  if(intake==='accepted'){
    host.innerHTML='<section class="panel narrow"><h1>Ya completaste el cuestionario inicial</h1><a class="action" href="'+routes.student.href+'">Ir a mi espacio</a></section>';return;
  }
  if(!intake||intake==='unavailable'){
    host.innerHTML='<section class="panel narrow"><h1>Invitación sin acceso</h1><p>Revisá si ingresaste con el correo indicado en la invitación y pedile a tu entrenador un enlace vigente si lo necesitás.</p><a class="action" href="'+routes.student.href+'">Ir a mi espacio</a></section>';return;
  }
  if(intake==='pending')await run(db.rpc('fit_mark_intake_open',{p_token:token}));
  let commercial=await readCommerce(token);
  function mountCommerce(){
    if(!commercial)return;
    const panel=document.createElement('div');
    host.append(panel);
    const render=data=>{panel.innerHTML=studentCommerce(data,{intro:true});};
    render(commercial);
    panel.onsubmit=async event=>{
      if(event.target.dataset.form!=='commerce-select')return;
      event.preventDefault();
      const button=event.submitter;
      button.disabled=true;
      try{
        await selectOffer(event.target,token);
        commercial=await readCommerce(token);
        render(commercial);
        feedback('Solicitud enviada. Revisá los datos de cobro.');
      }catch(error){feedback(error.message,true);}
      finally{button.disabled=false;}
    };
  }
  function questionnaireReceived(){
    host.innerHTML='<section class="panel narrow"><h1>Cuestionario recibido</h1><p>Federico puede revisarlo desde su panel.</p>'+
      '<div id="initial-photos"></div><a class="action" href="'+routes.student.href+'">Ir a mi espacio</a></section>';
    mountInitialPhotos(host.querySelector('#initial-photos'),{token}).catch(error=>feedback(error.message,true));
  }
  if(intake==='submitted'){
    questionnaireReceived();mountCommerce();return;
  }
  host.innerHTML='<section class="panel narrow"><h1>Tu punto de partida</h1><p class="muted">'+esc(user.email)+'</p><p id="stage" aria-live="polite"></p>'+
    '<form id="questionnaire">'+sections.map(([id,label,prompts],i)=>'<fieldset data-section="'+id+'"'+(i?' hidden':'')+'><legend>'+esc(label)+'</legend>'+
      prompts.map(prompt).join('')+(i===3?
      '<details open><summary>Privacidad y consentimiento</summary><p>Federico Aguirre y tu cuenta pueden consultar las respuestas para evaluar y organizar tu entrenamiento. Podés omitir mediciones y limitaciones. Usá tu enlace de invitación para volver a contactar al entrenador si necesitás revisar, corregir o pedir la eliminación de tus datos.</p>'+
      '<p>El cuestionario sirve para planificar el entrenamiento. Las fotografías de progreso son opcionales y requieren un permiso separado en tu expediente.</p></details>'+
      '<label><input type="checkbox" name="consent" required> Acepto que Federico Aguirre reciba y conserve estas respuestas para el seguimiento de mi entrenamiento.</label>':'')+'</fieldset>').join('')+
    '<div class="actions"><button id="back" type="button">Anterior</button><button id="next" type="button" class="primary">Siguiente</button><button id="send" type="submit" class="primary">Enviar cuestionario</button></div></form></section>';
  const form=host.querySelector('form'), steps=[...form.querySelectorAll('fieldset')];
  let stage=0;
  const show=()=>{
    steps.forEach((step,i)=>step.hidden=i!==stage);
    host.querySelector('#stage').textContent='Paso '+(stage+1)+' de '+steps.length;
    host.querySelector('#back').hidden=stage===0;
    host.querySelector('#next').hidden=stage===steps.length-1;
    host.querySelector('#send').hidden=stage!==steps.length-1;
  };
  const valid=()=>[...steps[stage].querySelectorAll('input,textarea,select')].every(input=>input.reportValidity());
  host.querySelector('#back').onclick=()=>{stage--;show();};
  host.querySelector('#next').onclick=()=>{if(valid()){stage++;show();}};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(stage!==steps.length-1 || !valid())return;
    const submit=event.submitter;
    submit.disabled=true;
    try{
      const answers=Object.fromEntries(steps.map(step=>[step.dataset.section,Object.fromEntries(
        [...step.querySelectorAll('input:not([type="checkbox"]),textarea,select')].map(input=>[input.name,input.value.trim()])
      )]));
      await run(db.rpc('fit_submit_invite',{p_token:token,p_answers:answers,p_consent:form.elements.consent.checked}));
      questionnaireReceived();
      mountCommerce();
      feedback('Cuestionario enviado.');
    }catch(error){feedback(error.message,true);}finally{submit.disabled=false;}
  };
  show();
  mountCommerce();
}
