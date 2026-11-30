import {db,run,esc,routes} from './api.js';
import {authScreen,inviteScreen,invitationToken} from './onboarding.js';
import {coachScreen,studentScreen} from './spaces.js?v=modalidades1';

const app=document.querySelector('#app'), banner=document.querySelector('#status'), logout=document.querySelector('#logout');
const space=document.documentElement.dataset.space;
if(space==='coach' && window.fitIcon)logout.insertAdjacentHTML('afterbegin',window.fitIcon('logout'));
let clear=()=>{}, rendering=Promise.resolve(), authUser, recovery=false;

function feedback(message,error=false){
  banner.hidden=false;
  banner.textContent=message;
  banner.classList.toggle('error',error);
}
function unauthorized(){
  app.innerHTML='<section class="panel narrow"><h1>Acceso de entrenador</h1><p>La cuenta autenticada no tiene permisos para este panel.</p><a href="'+routes.student.href+'">Ir a mi espacio</a></section>';
}
async function draw(){
  clear();clear=()=>{};
  const token=space==='invite'?invitationToken():null;
  const session=(await run(db.auth.getSession())).session;
  logout.hidden=!session;
  if(!session || recovery){
    authUser=null;
    authScreen(app,space,token,feedback,refresh,recovery);
    return;
  }
  const {user}=await run(db.auth.getUser());
  authUser=user.id;
  if(space==='invite'){inviteScreen(app,user,token,feedback);return;}
  if(space==='student'){clear=await studentScreen(app,user,feedback);return;}
  const coach=await run(db.from('fit_coaches').select('user_id,display_name,whatsapp').eq('user_id',user.id).maybeSingle());
  if(!coach){unauthorized();return;}
  clear=await coachScreen(app,user,coach,feedback);
}
function refresh(endRecovery=false){
  if(endRecovery)recovery=false;
  rendering=rendering.then(draw).catch(error=>{
    feedback(error.message,true);
    app.innerHTML='<section class="panel narrow"><h1>No pudimos cargar el espacio</h1><button type="button" id="retry">Reintentar</button></section>';
    app.querySelector('button').onclick=()=>refresh();
  });
  return rendering;
}
logout.onclick=async()=>{
  try{await run(db.auth.signOut());banner.hidden=true;await refresh(true);}
  catch(error){feedback(error.message,true);}
};
db.auth.onAuthStateChange((event,session)=>{
  if(event==='PASSWORD_RECOVERY'){recovery=true;setTimeout(()=>refresh(),0);}
  if(event==='SIGNED_OUT'&&authUser)setTimeout(()=>refresh(),0);
});
await refresh();
