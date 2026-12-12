(() => {
'use strict';
const INACTIVITY_MS=10*60*1000;
const WARNING_MS=60*1000;
const TABLE='cvstudio_ops_stage_collaborators';
const WORKSPACE='centro-operaciones-prueba';
let session=null, lastActivity=Date.now(), warningTimer=null, logoutTimer=null, presenceTimer=null, away=false, signingOut=false;
const db=()=>window.cvstudioSupabase;
const emailOf=user=>String(user?.email||'').trim().toLowerCase();

function accessStatus(text,{stopped=false,retry=false,login=false}={}){
  document.getElementById('opsAccessMessage').textContent=text;
  document.getElementById('opsLogin').hidden=!login;
  document.getElementById('opsAccessActions').hidden=!retry;
  document.getElementById('opsAccessRetry').hidden=!retry;
  if(stopped){
    document.body.classList.replace('auth-pending','auth-denied');
    document.body.classList.add('auth-denied');
    document.querySelector('[data-ops-access]').hidden=false;
  }
}

const loginMessages={
  inactive:'La sesión venció por inactividad. Volvé a ingresar.',
  signed_out:'Cerraste la sesión correctamente.',
  expired:'La sesión venció. Volvé a ingresar.',
  session:'Volvé a ingresar para recuperar el acceso.',
  profile_missing:'La cuenta no tiene un perfil habilitado para el Centro de Operaciones.'
};
const loginForm=document.getElementById('opsLogin');
window.CVStudioPasswordFields.enhance(loginForm);
loginForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const submit=loginForm.querySelector('[type=submit]');
  if(submit.disabled)return;
  submit.disabled=true;
  const message=document.getElementById('opsAccessMessage');
  const password=loginForm.elements.namedItem('password');
  message.textContent='Verificando credenciales…';
  let redirecting=false;
  try{
    const {data,error}=await db().auth.signInWithPassword({
      email:loginForm.elements.namedItem('email').value.trim(),
      password:password.value
    });
    if(error||!data?.session){
      message.textContent=error?.status===429
        ? 'Hubo demasiados intentos. Esperá unos minutos antes de volver a probar.'
        : 'No pudimos iniciar sesión con esos datos. Revisá el correo y la contraseña.';
      return;
    }
    redirecting=true;
    history.replaceState(null,'','/centro-operaciones-prueba/#inicio');
    location.reload();
  }catch{
    message.textContent='No se pudo conectar con el servicio de acceso. Volvé a intentar.';
  }finally{
    password.value='';
    if(!redirecting)submit.disabled=false;
  }
});

function withinTime(request){
  let timer;
  const deadline=new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new Error('La verificación no respondió a tiempo. Revisá tu conexión y reintentá.')),15000);
  });
  return Promise.race([request,deadline]).finally(()=>clearTimeout(timer));
}

function modal(html,locked=false){
  const host=document.getElementById('appModal'),content=document.getElementById('modalContent');
  if(!host||!content)return;
  content.innerHTML=html; host.hidden=false; host.dataset.locked=locked?'true':'false';
  host.querySelectorAll('[data-close-modal]').forEach(el=>el.onclick=()=>{if(host.dataset.locked!=='true')host.hidden=true;});
}
function closeModal(){const host=document.getElementById('appModal');if(host&&host.dataset.locked!=='true')host.hidden=true;}
async function ownCollaborator(){
  if(!session?.user)return null;
  const {data,error}=await withinTime(db().from(TABLE).select('id,payload').eq('workspace_id',WORKSPACE));
  if(isExpired(error))throw error;
  if(error)throw new Error('No se pudo verificar el perfil y los permisos. Reintentá en unos instantes.');
  const rows=data||[];
  return rows.find(row=>row.payload?.authUserId===session.user.id) ||
    rows.find(row=>!row.payload?.authUserId&&emailOf(row.payload)===emailOf(session.user)) || null;
}
async function updatePresence(status){
  // Sólo Dirección modifica fichas del personal. La presencia del colaborador
  // no puede reescribir su propio rol ni permisos desde el navegador.
  if(window.CVStudioAccess?.owner!==true)return;
  const row=await ownCollaborator(); if(!row)return;
  // Si Auth confirma que la contraseña ya fue cambiada, jamás reinstaurar el aviso
  // desde datos atrasados del perfil al registrar presencia.
  const completed=session?.user?.user_metadata?.must_change_password===false;
  row.payload={...row.payload,presenceStatus:status,lastSeen:new Date().toISOString(),...(completed?{mustChangePassword:false}:{})};
  await db().from(TABLE).update({payload:row.payload,updated_at:new Date().toISOString()}).eq('workspace_id',WORKSPACE).eq('id',row.id);
}
async function logout(reason='manual'){
  if(signingOut)return;
  signingOut=true;
  clearTimeout(warningTimer);clearTimeout(logoutTimer);clearInterval(presenceTimer);
  updatePresence('offline').catch(()=>{});
  try{
    const {error}=await withinTime(db().auth.signOut());
    if(error)throw error;
    session=null;
    location.replace('/centro-operaciones-prueba/?status='+(reason==='inactive'?'inactive':'signed_out'));
  }catch{
    accessStatus('No se pudo confirmar el cierre de sesión. Reintentá antes de continuar.',{stopped:true,retry:true});
    const retry=document.getElementById('opsAccessRetry');
    retry.hidden=false;
    retry.onclick=()=>logout(reason);
    document.getElementById('appModal').hidden=true;
    signingOut=false;
  }
}
function showExpiryWarning(){
  away=true; updatePresence('away').catch(()=>{});
  modal(`<h2 id="modalTitle">Sesión a punto de expirar</h2><p style="color:var(--muted)">Detectamos inactividad. Por seguridad, la sesión se cerrará en 60 segundos.</p><div class="session-countdown" id="sessionCountdown">60</div><div class="modal-actions"><button class="button secondary" id="logoutNow">Cerrar sesión</button><button class="button primary" id="keepSession">Continuar trabajando</button></div>`,true);
  let remaining=60; const el=document.getElementById('sessionCountdown');
  const interval=setInterval(()=>{remaining--;if(el)el.textContent=String(Math.max(remaining,0));if(remaining<=0)clearInterval(interval);},1000);
  document.getElementById('keepSession').onclick=()=>{clearInterval(interval);document.getElementById('appModal').dataset.locked='false';document.getElementById('appModal').hidden=true;document.body.style.overflow='';registerActivity(true);};
  document.getElementById('logoutNow').onclick=()=>logout('manual');
}
function armTimers(){
  clearTimeout(warningTimer);clearTimeout(logoutTimer);
  const elapsed=Date.now()-lastActivity;
  warningTimer=setTimeout(showExpiryWarning,Math.max(0,INACTIVITY_MS-WARNING_MS-elapsed));
  logoutTimer=setTimeout(()=>logout('inactive'),Math.max(0,INACTIVITY_MS-elapsed));
}
function registerActivity(force=false){
  const now=Date.now(); if(!force&&now-lastActivity<15000)return;
  lastActivity=now; if(away){away=false;updatePresence('online').catch(()=>{});} armTimers();
}
async function forcePasswordChange(){
  modal(`<h2 id="modalTitle">Creá tu contraseña personal</h2><p style="color:var(--muted)">Por seguridad, reemplazá la contraseña temporal antes de comenzar.</p><form id="passwordChangeForm" class="form-grid" method="post"><div data-password-field><label for="opsNewPassword">Nueva contraseña</label><input id="opsNewPassword" name="password" type="password" minlength="10" required autocomplete="new-password"></div><div data-password-field><label for="opsConfirmPassword">Repetir contraseña</label><input id="opsConfirmPassword" name="confirm" type="password" minlength="10" required autocomplete="new-password"></div><div class="modal-actions" style="grid-column:1/-1"><button type="submit" class="button primary">Guardar y continuar</button></div></form>`,true);
  window.CVStudioPasswordFields.enhance(document.getElementById('passwordChangeForm'));
  document.getElementById('passwordChangeForm').onsubmit=async event=>{
    event.preventDefault(); const form=event.currentTarget,p=form.password.value,c=form.confirm.value,btn=form.querySelector('[type=submit]');
    if(p!==c){alert('Las contraseñas no coinciden.');return;} if(p.length<10){alert('Usá al menos 10 caracteres.');return;}
    btn.disabled=true;btn.textContent='Guardando…';
    const metadata={...(session.user.user_metadata||{}),must_change_password:false};
    const {data,error}=await db().auth.updateUser({password:p,data:metadata});
    if(error){alert(error.message);btn.disabled=false;btn.textContent='Guardar y continuar';return;}
    // Refrescamos el usuario actual sin confiar en el metadata cacheado por getSession.
    const verified=await db().auth.getUser();
    session=(await db().auth.getSession()).data.session;
    if(session?.user)session.user={...session.user,...(verified.data?.user||data.user||{}),user_metadata:{...(session.user.user_metadata||{}),must_change_password:false}};
    const row=await ownCollaborator().catch(()=>null);
    if(row){
      if(window.CVStudioAccess?.owner===true){
        row.payload={...row.payload,mustChangePassword:false,authStatus:'Activo'};
        const saved=await db().from(TABLE).update({payload:row.payload,updated_at:new Date().toISOString()}).eq('workspace_id',WORKSPACE).eq('id',row.id);
        if(saved.error)console.warn('[CVStudio] Perfil pendiente de sincronizar',saved.error.message);
      }
    }
    const host=document.getElementById('appModal');host.dataset.locked='false';host.hidden=true;document.body.style.overflow='';
    updatePresence('online').catch(()=>{});
  };
}
function resetAccess(){
  session=null;
  clearTimeout(warningTimer);clearTimeout(logoutTimer);clearInterval(presenceTimer);
  const access=window.CVStudioAccess;
  if(access)Object.assign(access,{ready:false,owner:false,level:'Aprendiz',collaborator:null});
  document.getElementById('appModal').hidden=true;
}
async function expiredSession(client){
  resetAccess();
  try{
    const {error}=await withinTime(client.auth.signOut({scope:'local'}));
    if(error&&!isExpired(error))console.warn('[CVStudio] No se pudo limpiar la sesión de este navegador.');
  }catch{
    console.warn('[CVStudio] No se pudo limpiar la sesión de este navegador.');
  }
  accessStatus('La sesión venció o se cerró. Volvé a ingresar.',{stopped:true,login:true});
}
async function bootstrapSession(){
  const client=db();
  if(!client)throw new Error('No se pudo cargar la conexión segura del Centro.');
  if(!window.CVStudioAccess)throw new Error('El Centro no terminó de cargar. Reintentá.');
  accessStatus('Recuperando la sesión guardada…');
  const stored=await withinTime(client.auth.getSession());
  if(isExpired(stored.error))return expiredSession(client);
  if(stored.error)throw new Error('No se pudo recuperar la sesión del servicio de acceso.');
  if(!stored.data?.session?.user){
    const status=new URLSearchParams(location.search).get('status');
    accessStatus(Object.hasOwn(loginMessages,status)?loginMessages[status]:'',{stopped:true,login:true});
    return;
  }
  accessStatus('Verificando la sesión con el servicio de acceso…');
  const verified=await withinTime(client.auth.getUser());
  if(isExpired(verified.error))return expiredSession(client);
  if(verified.error||!verified.data?.user)throw new Error('El servicio de acceso no pudo confirmar la sesión.');
  if(verified.data.user.id!==stored.data.session.user.id)throw new Error('La cuenta activa cambió durante el acceso. Volvé a cargar el Centro.');
  session={...stored.data.session,user:verified.data.user};
  accessStatus('Validando el perfil y los permisos…');
  const [authority,row]=await Promise.all([
    withinTime(client.rpc('cvstudio_ops_is_director')),
    ownCollaborator()
      .catch(error=>{if(isExpired(error))return {sessionError:error};throw error;})
  ]);
  if(isExpired(authority.error)||row?.sessionError)return expiredSession(client);
  if(authority.error||typeof authority.data!=='boolean')throw new Error('No se pudo verificar la autorización de Dirección. Reintentá en unos instantes.');
  const collab=row?.payload;
  const blocked=collab&&(['suspendido','archivado','inactivo'].includes(String(collab.status||'').toLowerCase())||['suspendido','archivado','inactivo'].includes(String(collab.authStatus||'').toLowerCase()));
  const isOwner=authority.data;
  const name=collab?.name||session.user.user_metadata?.full_name||emailOf(session.user).split('@')[0]||'Colaborador';
  const rawRole=collab?.role||'Aprendiz';
  const roleMap={'Administrador':'Director','Coordinador':'Líder','Producción':'Operario','Diseñador':'Operario','Redactor':'Operario','Corrector':'Operario','Editor LinkedIn':'Operario','Portfolio':'Operario','Marketing':'Operario','Atención al cliente':'Operario'};
  const accessLevel=isOwner?'Director':(roleMap[rawRole]||rawRole);
  if((!collab&&!isOwner)||blocked){
    accessStatus(blocked
      ? 'El perfil de esta cuenta está inactivo.'
      : 'Confirmamos tu identidad, pero esta cuenta no está vinculada a un perfil habilitado para el Centro de Operaciones. Ingresá con otra cuenta.',{stopped:true,login:true});
    return;
  }
  window.CVStudioAccess.set(accessLevel,collab,isOwner);
  const profile=document.getElementById('profileMenu');
  if(profile){profile.querySelector('strong').textContent=name;profile.querySelector('.avatar').textContent=name.charAt(0).toUpperCase();profile.querySelector('small').textContent=accessLevel==='Director'?'Administrador':accessLevel;profile.onclick=()=>{if(confirm('¿Cerrar sesión del Centro de Operaciones?'))logout('manual');};}
  updatePresence('online').catch(()=>{});
  lastActivity=Date.now();
  ['pointerdown','keydown','touchstart','scroll'].forEach(type=>window.addEventListener(type,()=>registerActivity(),{passive:true,capture:true}));
  armTimers(); presenceTimer=setInterval(()=>updatePresence(away?'away':'online').catch(()=>{}),60000);
  // Solo solicitar cambio de contraseña si NO hay confirmación explícita de que se
  // realizó en Auth o en el perfil. Las banderas antiguas no deben vencer a un false.
  const authFlag=session.user.user_metadata?.must_change_password;
  const profileFlag=collab?.mustChangePassword;
  const passwordComplete=authFlag===false||profileFlag===false;
  if(!passwordComplete&&(authFlag===true||profileFlag===true))await forcePasswordChange();
  document.querySelector('[data-ops-access]').hidden=true;
  document.body.classList.remove('auth-pending');
  client.auth.onAuthStateChange((event,currentSession)=>{
    if(event==='TOKEN_REFRESHED'&&session&&currentSession?.user?.id===session.user.id)session=currentSession;
    if(event==='SIGNED_OUT'&&!signingOut){
      resetAccess();
      accessStatus('La sesión se cerró. Volvé a ingresar.',{stopped:true,login:true});
    }
  });
}
function isExpired(error){
  return Boolean(error&&(error.name==='AuthSessionMissingError'||error.status===401||
    ['session_not_found','session_expired','refresh_token_not_found','refresh_token_already_used','bad_jwt','invalid_jwt','PGRST301','PGRST303'].includes(error.code)));
}
const ready=window.CVStudioAccess||document.readyState==='complete'
  ? Promise.resolve()
  : new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
window.CVStudioAuthReady=ready.then(bootstrapSession).catch(error=>{
  accessStatus(error.message||'No se pudo completar el acceso al Centro.',{stopped:true,retry:true});
  document.getElementById('opsAccessRetry').onclick=()=>location.reload();
});
window.addEventListener('pagehide',()=>{updatePresence('offline').catch(()=>{});});
})();
