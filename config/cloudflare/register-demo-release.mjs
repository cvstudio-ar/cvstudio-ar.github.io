import {required,report} from './project-checks.mjs';
import { appendFile, readFile } from 'node:fs/promises';

const sources=JSON.parse(await readFile(new URL('./demos/private-agenda-sources.json',import.meta.url),'utf8'));
const endpoint='https://eqepkoegzyqklpxkrkhm.supabase.co/functions/v1/demo-release-register';
const audience='cvstudio-demo-release';
const version=process.env.DEMO_WORKER_VERSION;
if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(version ?? '')) throw new Error('Versión del Worker no verificada.');
if(Object.keys(sources).length){
  const issuerUrl=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  if(issuerUrl.protocol!=='https:') throw new Error('El emisor de GitHub no usa HTTPS.');
  issuerUrl.searchParams.set('audience',audience);
  const oidc=await fetch(issuerUrl,{headers:{Authorization:`Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}`},
    redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!oidc.ok) throw new Error(`GitHub no emitió el testigo de la ejecución (HTTP ${oidc.status}).`);
  const {value:token}=await oidc.json();
  if(typeof token!=='string'||token.length>8192) throw new Error('GitHub devolvió un testigo inválido.');
  let attempted=0,confirmed=0,blocked=false;
  for(const [slug,source] of Object.entries(sources)){
    if(process.argv[2]==='persistentes'&&!source.persistent)continue;
    attempted++;
    try{
    const reply=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
      body:JSON.stringify({slug,name:source.name,sourceCommit:source.commit,version}),
      redirect:'error',signal:AbortSignal.timeout(12000)});
    if(!reply.ok) throw new Error(`El Centro no confirmó el registro de ${slug} (HTTP ${reply.status}).`);
    const {registered}=await reply.json();
    if(registered!==true) throw new Error(`El Centro no confirmó el registro de ${slug}.`);
    }catch{
      blocked ||= required(slug);
      await report(slug,'Registro sin confirmar','Revisar en el Centro',required(slug)?'error':'warning');
      continue;
    }
    confirmed++;
    console.log(`Registro confirmado en el Centro: ${slug}.`);
    if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,`- Registrada en el Centro: ${slug}\n`);
  }
  if(blocked||(attempted&&!confirmed))throw Error('Falta confirmar un registro requerido o el servicio central.');
}
