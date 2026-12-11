import { createRemoteJWKSet, jwtVerify } from 'npm:jose@6.2.3';
import { vaultCrypto } from '../client-vault/crypto.mjs';

const issuer='https://token.actions.githubusercontent.com';
const keys=createRemoteJWKSet(new URL(issuer+'/.well-known/jwks'));
const repository='cvstudio-ar/cvstudio-ar.github.io';
const ref='refs/heads/main';
const reply=(status:number,body:object)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});

Deno.serve(async req=>{
  if(req.method!=='POST')return reply(405,{error:'Método no permitido.'});
  const token=req.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_.-]{30,8192})$/)?.[1];
  if(!token)return reply(401,{error:'Se requiere una ejecución autorizada.'});
  let claims;
  try{claims=(await jwtVerify(token,keys,{issuer,audience:'cvstudio-demo-vault',algorithms:['RS256'],
    maxTokenAge:'5m',requiredClaims:['exp','iat','nbf']})).payload;}
  catch{return reply(401,{error:'No se pudo verificar la ejecución.'});}
  if(claims.repository!==repository||claims.repository_id!=='1305289500'||claims.repository_owner_id!=='306629877'||
    claims.actor_id!=='306629877'||claims.ref!==ref||claims.workflow_ref!==repository+'/.github/workflows/cloudflare-demos.yml@'+ref||
    claims.event_name!=='workflow_dispatch'||claims.runner_environment!=='github-hosted'||typeof claims.run_id!=='string'||
    !/^[1-9][0-9]{0,14}$/.test(claims.run_id))return reply(403,{error:'Ejecución fuera del alcance.'});

  try{
    const reader=req.body?.getReader();
    if(!reader)return reply(400,{error:'Datos inválidos.'});
    const decoder=new TextDecoder('utf-8',{fatal:true});
    let raw='',bytes=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>512){await reader.cancel();return reply(400,{error:'Datos inválidos.'});}
      raw+=decoder.decode(value,{stream:true});
    }
    const {slug,password,operation}=JSON.parse(raw+decoder.decode());
    const statusOnly=operation==='status';
    const verifyOnly=operation==='verify';
    if(typeof slug!=='string'||slug.length>40||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||
       (!statusOnly&&!verifyOnly&&(typeof password!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(password))))return reply(400,{error:'Datos inválidos.'});
    const base=Deno.env.get('SUPABASE_URL'), service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if(!base||!service)return reply(503,{error:'Bóveda indisponible.'});
    const send=(path:string,body?:object)=>fetch(base+path,{method:body?'POST':'GET',redirect:'error',
      signal:AbortSignal.timeout(8000),headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined});
    if(verifyOnly){
      const read=await send('/rest/v1/rpc/cvstudio_master_verify_sealed_admin',{slug_value:slug});
      if(!read.ok)return reply(502,{error:'No se pudo comprobar el acceso cifrado.'});
      const stored=await read.json();
      if(stored?.skip===true)return reply(200,{verified:true,skipped:true});
      if(!stored?.id||!stored.sealed)return reply(404,{error:'No se encontró el acceso cifrado de la demo.'});
      const decrypted=await vaultCrypto(Deno.env.get('CVSTUDIO_CLIENT_VAULT_KEYS')).decrypt(stored.id,stored.id,stored.sealed);
      const origin='https://cvstudio.com.ar';
      const admin=origin+'/demos/'+slug+'/admin/';
      const login=await fetch(admin+'login/',{method:'POST',headers:{Origin:origin},
        body:new URLSearchParams({usuario:'admin',clave:decrypted}),redirect:'manual',signal:AbortSignal.timeout(8000)});
      const cookie=login.headers.get('Set-Cookie')?.split(';',1)[0];
      if(login.status!==303||!cookie?.startsWith('__Secure-cvstudio_demo='))return reply(502,{error:'El panel no validó el acceso guardado.'});
      try{
        const panel=await fetch(admin,{headers:{Cookie:cookie},redirect:'error',signal:AbortSignal.timeout(8000)});
        if(!panel.ok||!(await panel.text()).includes('Archivo de prueba'))return reply(502,{error:'No se confirmó el permiso de administración.'});
        return reply(200,{verified:true});
      }finally{
        await fetch(admin+'salir/',{method:'POST',headers:{Origin:origin,Cookie:cookie},
          redirect:'manual',signal:AbortSignal.timeout(8000)}).catch(()=>null);
      }
    }
    const found=await send('/rest/v1/rpc/cvstudio_master_demo_admin_status',
      {slug_value:slug,deployment_run:statusOnly?null:Number(claims.run_id)});
    if(!found.ok)return reply(502,{error:'No se pudo confirmar el desarrollo registrado.'});
    const project=await found.json();
    if(statusOnly)return reply(200,{prepared:project?.prepared===true});
    if(!/^[a-f0-9-]{36}$/.test(project?.id??''))return reply(404,{error:'Desarrollo de esta ejecución no encontrado.'});
    const cipher=vaultCrypto(Deno.env.get('CVSTUDIO_CLIENT_VAULT_KEYS'));
    const sealed=await cipher.encrypt(project.id,project.id,password);
    if(await cipher.decrypt(project.id,project.id,sealed)!==password)return reply(502,{error:'No se verificó el cifrado.'});
    const saved=await send('/rest/v1/rpc/cvstudio_master_store_demo_admin',
      {project_id:project.id,deployment_run:Number(claims.run_id),envelope:sealed});
    if(!saved.ok||await saved.json()!==true)return reply(409,{error:'No se confirmó el guardado; se conserva cualquier acceso existente.'});
    return reply(200,{stored:true});
  }catch{return reply(502,{error:'No se pudo registrar la credencial cifrada.'});}
});
