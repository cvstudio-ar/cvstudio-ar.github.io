import {vaultCrypto} from './crypto.mjs';

const base=Deno.env.get('SUPABASE_URL')!;
const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const allowedOrigins=new Set(['https://cvstudio.com.ar','https://www.cvstudio.com.ar']);
const categories=new Set(['Panel administrativo','Cloudflare','GitHub','Supabase','NIC Argentina','Correo electrónico','Hosting','Otros servicios']);
const fieldLimits={name:120,category:40,url:700,username:300,email:300,holder:20,notes:2000};
const uuid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
const sessionToken=(token:string)=>/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)&&token.length<=6000;
type Context={actor:string,session:string,email:string};
type Input=Record<string,unknown>;

class RequestError extends Error {
  readonly status:number;
  readonly code?:string;
  constructor(status:number,message:string,code?:string){super(message);this.status=status;this.code=code;}
}
const denied=()=>new RequestError(403,'La bóveda está reservada a la cuenta de Dirección autorizada.','direction_required');
const expiredSession=()=>new RequestError(401,'Tu sesión del Centro venció. Iniciá sesión nuevamente.','session_expired');
const verificationRequired=()=>new RequestError(401,'Validá tu identidad para consultar o copiar contraseñas.','verification_required');
const invalid=()=>new RequestError(400,'Revisá los datos del acceso.');
const configMissing=()=>new RequestError(503,'La clave privada de la bóveda todavía no está configurada.');
async function call(path:string,apiKey:string,token:string|null,body?:Input){
  return await fetch(base+path,{
    method:body===undefined?'GET':'POST',redirect:'error',
    headers:{apikey:apiKey,'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(8000)
  });
}
async function context(bearer:string):Promise<Context>{
  const response=await call('/rest/v1/rpc/cvstudio_client_credential_context',anon,bearer,{});
  if(response.status===401)throw expiredSession();
  if(response.status>=500)throw new RequestError(502,'No se pudo verificar tu sesión del Centro en este momento.');
  if(!response.ok)throw denied();
  const ctx=await response.json();
  if(!ctx||!uuid(ctx.actor)||!uuid(ctx.session)||typeof ctx.email!=='string'||!ctx.email)throw denied();
  return ctx;
}
async function operation(ctx:Context,target:unknown,item:unknown,action:string,fields:Input|null=null,envelope:Input|null=null,expected:unknown=null){
  const response=await call('/rest/v1/rpc/cvstudio_client_credential_operation',service,service,{
    actor_id:ctx.actor,session_id:ctx.session,target,item,action,fields,envelope,expected
  });
  if(response.ok)return await response.json();
  const failure=await response.json().catch(()=>({}));
  if(failure.code==='42501')throw denied();
  if(failure.code==='P0002')throw new RequestError(404,'El acceso o el cliente ya no está disponible.');
  if(failure.code==='40001'||failure.code==='23505')throw new RequestError(409,'El acceso cambió. Actualizá la ficha y volvé a abrirlo.');
  if(['22023','23514'].includes(failure.code))throw invalid();
  throw new RequestError(502,'La bóveda no pudo completar la operación.');
}
let configuredCrypto:ReturnType<typeof vaultCrypto>|undefined;
const crypt=()=>{
  if(!configuredCrypto){
    try{configuredCrypto=vaultCrypto(Deno.env.get('CVSTUDIO_CLIENT_VAULT_KEYS'));}
    catch{throw configMissing();}
  }
  return configuredCrypto;
};

function metadata(body:unknown){
  if(body===null||typeof body!=='object'||Array.isArray(body))throw invalid();
  const fields:Record<string,string>={};
  for(const [key,max] of Object.entries(fieldLimits)){
    const value=(body as Input)[key];
    if(value===undefined||value==='')continue;
    if(typeof value!=='string'||value.length>max)throw invalid();
    fields[key]=value.trim();
  }
  if(!fields.name||!categories.has(fields.category)||!['CVStudio','Cliente'].includes(fields.holder))throw invalid();
  if(fields.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))throw invalid();
  if(fields.url){
    let url:URL;
    try{url=new URL(fields.url);}catch{throw invalid();}
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw invalid();
    fields.url=url.href;
  }
  return fields;
}

function sessionId(token:string){
  const part=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
  try{return JSON.parse(atob(part)).session_id;}catch{return null;}
}

async function confirmIdentity(ctx:Context,target:unknown,verification:unknown,bearer:string){
  if(typeof verification!=='string'||!verification||verification.length>512)throw invalid();
  if(await operation(ctx,target,null,'rate')!==true)throw new RequestError(429,'Esperá cinco minutos antes de volver a validar tu identidad.');
  const response=await call('/auth/v1/token?grant_type=password',anon,null,{email:ctx.email,password:verification});
  if(response.status===429)throw new RequestError(429,'Esperá unos minutos antes de volver a validar tu identidad.','try_later');
  if(!response.ok){
    const error=await response.json().catch(()=>null);
    if(error?.error_code==='invalid_credentials')
      throw new RequestError(401,'La contraseña no coincide con la cuenta de Dirección de esta sesión. Revisala y volvé a intentar.','incorrect_password');
    if(error?.error_code==='email_not_confirmed')
      throw new RequestError(403,'Confirmá el correo de la cuenta de Dirección antes de validar tu identidad.','email_not_confirmed');
    throw new RequestError(502,'El servicio de autenticación no pudo validar tu identidad. Volvé a intentar.');
  }
  const signed=await response.json();
  const token=signed.access_token;
  if(typeof token!=='string'||!sessionToken(token)||!uuid(sessionId(token))||sessionId(token)===ctx.session)
    throw new RequestError(502,'No se pudo comprobar la validación de identidad.');
  // The token was issued directly by Supabase Auth for a separate transient session.
  const logout=await call('/auth/v1/logout?scope=local',anon,token,{});
  if(!logout.ok||signed.user?.id!==ctx.actor)
    throw new RequestError(502,'No se pudo cerrar la sesión temporal de validación.');
  const current=await context(bearer);
  if(current.actor!==ctx.actor||current.session!==ctx.session)throw denied();
}

const verificationSeconds=300;
const encoder=new TextEncoder();
let verificationKey:Promise<CryptoKey>|undefined;
const keyForVerification=()=>verificationKey??=crypto.subtle.importKey('raw',encoder.encode(service),
  {name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const verificationData=(ctx:Context,expires:number)=>
  encoder.encode(`cvstudio:client-vault:identity:v1:${ctx.actor}:${ctx.session}:${expires}`);
async function issueVerification(ctx:Context){
  const expires=Math.floor(Date.now()/1000)+verificationSeconds;
  const signature=new Uint8Array(await crypto.subtle.sign('HMAC',await keyForVerification(),verificationData(ctx,expires)));
  return {proof:`${expires}.${Array.from(signature,byte=>byte.toString(16).padStart(2,'0')).join('')}`,expiresIn:verificationSeconds};
}
async function verifyIdentityProof(ctx:Context,proof:unknown){
  const match=typeof proof==='string'&&/^(\d{10})\.([a-f0-9]{64})$/.exec(proof);
  if(!match)throw verificationRequired();
  const expires=Number(match[1]);
  const now=Math.floor(Date.now()/1000);
  if(expires<=now||expires>now+verificationSeconds)throw verificationRequired();
  const bytes=Uint8Array.from(match[2].match(/../g)!,byte=>Number.parseInt(byte,16));
  if(!await crypto.subtle.verify('HMAC',await keyForVerification(),bytes,verificationData(ctx,expires)))
    throw verificationRequired();
}

async function readInput(req:Request):Promise<Input>{
  const reader=req.body?.getReader();
  if(!reader)throw invalid();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let raw='',size=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>16000){await reader.cancel();throw invalid();}
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();
    const shape=JSON.parse(raw);
    if(!shape||typeof shape!=='object'||Array.isArray(shape))throw invalid();
    return shape;
  }catch{throw invalid();}finally{reader.releaseLock();}
}

Deno.serve(async req=>{
  const origin=req.headers.get('Origin');
  const headers:Record<string,string>={
    'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Pragma':'no-cache',
    'X-Content-Type-Options':'nosniff','Vary':'Origin'
  };
  if(origin&&allowedOrigins.has(origin)){
    headers['Access-Control-Allow-Origin']=origin;
    headers['Access-Control-Allow-Headers']='authorization, content-type, apikey, x-client-info';
    headers['Access-Control-Allow-Methods']='POST, OPTIONS';
  }
  const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
  try{
    if(origin&&!allowedOrigins.has(origin))return reply({error:'Origen no autorizado.'},403);
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(req.method!=='POST')return reply({error:'Método no permitido.'},405);
    const bearer=req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if(!bearer||!sessionToken(bearer))throw expiredSession();
    const ctx=await context(bearer);
    const body=await readInput(req);
    if(body.action==='status'){
      crypt();
      return reply({ready:true});
    }
    const {target,action,item,expected}=body;
    if(!uuid(target))throw invalid();
    if(action==='list')return reply(await operation(ctx,target,null,'list'));
    if(action==='verify'){
      crypt();
      await confirmIdentity(ctx,target,body.verification,bearer);
      return reply(await issueVerification(ctx));
    }
    if(action==='save'){
      const editing=item!==null&&item!==undefined;
      const password=body.password;
      if(editing&&(!uuid(item)||!Number.isSafeInteger(expected)))throw invalid();
      if(password!==undefined&&(typeof password!=='string'||!password||password.length>1200))throw invalid();
      if(!editing&&typeof password!=='string')throw invalid();
      const id=editing?item:crypto.randomUUID();
      const data=metadata(body.fields);
      const sealed=typeof password==='string'?await crypt().encrypt(target as string,id as string,password):null;
      await operation(ctx,target,id,'save',data,sealed,editing?expected:null);
      return reply({saved:true});
    }
    if(!uuid(item))throw invalid();
    if(action==='delete'){
      if(!Number.isSafeInteger(expected))throw invalid();
      await operation(ctx,target,item,'delete',null,null,expected);
      return reply({deleted:true});
    }
    if(action==='reveal'||action==='copy'){
      const crypto=crypt();
      if(body.proof===undefined&&body.verification!==undefined)
        await confirmIdentity(ctx,target,body.verification,bearer);
      else await verifyIdentityProof(ctx,body.proof);
      const sealed=await operation(ctx,target,item,'seal-read');
      let password:string;
      try{password=await crypto.decrypt(target as string,item as string,sealed);}
      catch{throw new RequestError(502,'La bóveda no pudo descifrar este acceso. El registro sigue guardado.','decrypt_failed');}
      await operation(ctx,target,item,action==='reveal'?'audit-reveal':'audit-copy',null,null,sealed.revision);
      return reply({password});
    }
    throw invalid();
  }catch(error){
    const safe=error instanceof RequestError?error:new RequestError(502,'La bóveda no pudo completar la operación.');
    return reply({error:safe.message,code:safe.code},safe.status);
  }
});
