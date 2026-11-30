import { readFile } from 'node:fs/promises';

function required(name) {
  const value=process.env[name]?.trim();
  if(!value)throw new Error('Falta '+name+'.');
  return value;
}

async function main() {
  const url=new URL(required('FIT_PROJECT_URL'));
  if(url.protocol!=='https:' || !/^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname) ||
      url.pathname!=='/' || url.search || url.hash || url.username || url.password)
    throw new Error('Ingresá la URL HTTPS del proyecto Supabase dedicado.');
  const key=required('FIT_PROJECT_KEY');
  if(!key.startsWith('sb_secret_'))throw new Error('Usá una clave secreta vigente del proyecto dedicado.');
  const email=required('FIT_COACH_EMAIL').toLowerCase();
  const name=required('FIT_COACH_NAME');
  const phone=(process.env.FIT_COACH_WHATSAPP || '').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 || name.length>100 ||
    (phone && !/^[0-9]{8,15}$/.test(phone)))throw new Error('Revisá el correo, el nombre y el teléfono del entrenador.');
  const headers={apikey:key,'Content-Type':'application/json'};
  const request=async (route, method, body)=>{
    const response=await fetch(new URL(route,url),{
      method,headers,body:body?JSON.stringify(body):undefined,redirect:'error'
    });
    if(!response.ok)throw new Error(method+' '+route.split('?')[0]+' devolvió HTTP '+response.status+'.');
    return response.status===204?null:response.json();
  };
  const resume=process.env.FIT_COACH_RESUME_ID?.trim();
  let account;
  if(resume){
    if(!/^[a-f0-9-]{36}$/i.test(resume))throw new Error('ID de cuenta inválido.');
    account=await request('/auth/v1/admin/users/'+resume,'GET');
    if(account.email!==email || account.app_metadata?.fit_coach_bootstrap!==true)
      throw new Error('El ID no corresponde a un alta administrativa del correo indicado.');
  }else{
    const password=(await readFile(required('FIT_COACH_PASSWORD_FILE'),'utf8')).replace(/\r?\n$/,'');
    if(Array.from(password).length<12 || Buffer.byteLength(password)>72)throw new Error('La contraseña debe tener al menos 12 caracteres y ocupar hasta 72 bytes.');
    account=await request('/auth/v1/admin/users','POST',{
      email,password,email_confirm:true,app_metadata:{fit_coach_bootstrap:true}
    });
  }
  if(!/^[a-f0-9-]{36}$/i.test(account.id))throw new Error('La API no devolvió un ID de usuario válido.');
  try{
    const profiles=await request('/rest/v1/fit_coaches?select=user_id&user_id=eq.'+account.id,'GET');
    if(!profiles.length){
      headers.Prefer='return=minimal';
      await request('/rest/v1/fit_coaches','POST',{user_id:account.id,display_name:name,whatsapp:phone});
    }
  }catch(error){
    throw new Error('Cuenta Auth '+account.id+' creada. Reintentá el perfil con FIT_COACH_RESUME_ID. '+error.message);
  }
  console.log('Cuenta de entrenador habilitada. ID:',account.id);
}

main().catch(error=>{console.error(error.message);process.exitCode=1;});
