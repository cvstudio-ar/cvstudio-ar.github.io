import { createRemoteJWKSet, jwtVerify } from 'npm:jose@6.2.3';

const issuer='https://token.actions.githubusercontent.com';
const keys=createRemoteJWKSet(new URL(issuer+'/.well-known/jwks'));
const audience='cvstudio-demo-release';
const repository='cvstudio-ar/cvstudio-ar.github.io';
const repositoryId='1305289500';
const ownerId='306629877';
const ref='refs/heads/main';
const workflow=repository+'/.github/workflows/cloudflare-demos.yml@'+ref;
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const shaPattern=/^[a-f0-9]{40}$/;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const decimal=/^[1-9][0-9]{0,14}$/;
const reply=(status:number,body:object)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});

Deno.serve(async request=>{
  if(request.method!=='POST')return reply(405,{error:'Método no permitido.'});
  const token=request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_.-]{30,8192})$/)?.[1];
  if(!token)return reply(401,{error:'Se requiere una ejecución autorizada.'});
  let claims;
  try{
    claims=(await jwtVerify(token,keys,{issuer,audience,algorithms:['RS256'],maxTokenAge:'5m',
      requiredClaims:['exp','iat','nbf']})).payload;
  }catch{return reply(401,{error:'No se pudo verificar la ejecución.'});}
  if(claims.repository!==repository||claims.repository_id!==repositoryId||claims.repository_owner_id!==ownerId||
     claims.actor_id!==ownerId||claims.ref!==ref||claims.workflow_ref!==workflow||claims.event_name!=='workflow_dispatch'||
     claims.runner_environment!=='github-hosted'||typeof claims.sha!=='string'||!shaPattern.test(claims.sha)||
     typeof claims.run_id!=='string'||!decimal.test(claims.run_id)||typeof claims.run_attempt!=='string'||
     !/^[1-9][0-9]{0,4}$/.test(claims.run_attempt))return reply(403,{error:'Ejecución fuera del alcance autorizado.'});
  let body;
  try{
    const reader=request.body?.getReader();
    if(!reader)throw new Error();
    const decoder=new TextDecoder('utf-8',{fatal:true});
    let total=0,raw='';
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>4096){await reader.cancel();throw new Error();}
      raw+=decoder.decode(value,{stream:true});
    }
    body=JSON.parse(raw+decoder.decode());
  }catch{return reply(400,{error:'Metadatos inválidos.'});}
  const {slug,name,sourceCommit,version}=body||{};
  if(!body||Object.keys(body).length!==4||typeof slug!=='string'||slug.length>40||!slugPattern.test(slug)||
     typeof name!=='string'||!name.trim()||name.length>100||typeof sourceCommit!=='string'||!shaPattern.test(sourceCommit)||
     typeof version!=='string'||!uuid.test(version))return reply(400,{error:'Metadatos inválidos.'});
  const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const base=Deno.env.get('SUPABASE_URL');
  if(!service||!base)return reply(503,{error:'Registro institucional indisponible.'});
  try{
    const result=await fetch(base+'/rest/v1/rpc/cvstudio_demo_release_register',{
      method:'POST',headers:{Authorization:`Bearer ${service}`,apikey:service,'Content-Type':'application/json'},
      body:JSON.stringify({demo_slug:slug,demo_name:name,source_commit:sourceCommit,worker_version:version,
        run_id:claims.run_id,run_attempt:Number(claims.run_attempt),release_commit:claims.sha}),
      redirect:'error',signal:AbortSignal.timeout(8000),
    });
    if(!result.ok)return reply(502,{error:'No se pudo guardar el registro del despliegue.'});
    const registered=await result.json();
    return registered===true?reply(200,{registered:true}):reply(409,{error:'La ficha ya existe o tiene un despliegue posterior.'});
  }catch{return reply(502,{error:'No se pudo completar el registro del despliegue.'});}
});
