import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const owner='cvstudio-ar';
const repository=`${owner}/cvstudio-ar.github.io`;
const catalogPath='config/cloudflare/demos/private-agenda-sources.json';
const [slug,title,...slots]=process.argv.slice(2);
const label=value=>typeof value==='string'&&value.trim()&&value.length<=100&&!value.includes('|');
if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug??'')||slug.length>40||
   !label(title)||slots.length<1||slots.length>8||!slots.every(label)){
  throw new Error('Uso: node config/desarrollos/publicar-master.mjs <slug-nuevo> <título> <horario> [otros horarios]');
}

let token;
try{
  const selected=execFileSync('git',['credential','fill'],{
    input:`protocol=https\nhost=github.com\npath=${repository}.git\n\n`,encoding:'utf8',
    env:{...process.env,GIT_TERMINAL_PROMPT:'0'},stdio:['pipe','pipe','ignore'],
  });
  token=selected.split(/\r?\n/).find(line=>line.startsWith('password='))?.slice(9);
}catch{throw new Error('Git Credential Manager no pudo usar la sesión existente.');}
if(!token)throw new Error('Falta la sesión de GitHub del repositorio central.');

async function api(path,{method='GET',body,missing=false}={}){
  const result=await fetch('https://api.github.com'+path,{
    method,body:body?JSON.stringify(body):undefined,
    headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json',
      'Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},
    redirect:'error',signal:AbortSignal.timeout(15000),
  });
  if(missing&&result.status===404)return null;
  if(!result.ok)throw new Error(`GitHub no confirmó ${method} (HTTP ${result.status}). Revisá la ejecución antes de reintentar.`);
  return result.status===204?null:result.json();
}

if((await api('/user')).login!==owner)throw new Error('El flujo de publicación requiere la cuenta de CVStudio ya autorizada.');
const root='/repos/'+repository;
const branch=()=>api(root+'/git/ref/heads/main').then(body=>body.object.sha);
const privateRepo=`${owner}/cvstudio-demo-${slug}`;
async function catalog(){
  const file=await api(root+'/contents/'+catalogPath+'?ref=main');
  return {file,entries:JSON.parse(Buffer.from(file.content,'base64').toString('utf8'))};
}
const registryFile=await api(root+'/contents/config/cloudflare/demos/registry.json?ref=main');
const registry=JSON.parse(Buffer.from(registryFile.content,'base64').toString('utf8'));
if(Object.hasOwn(registry,slug)||Object.hasOwn((await catalog()).entries,slug)||await api('/repos/'+privateRepo,{missing:true})){
  throw new Error('El slug ya existe. Revisá los recursos de la ejecución previa antes de continuar.');
}

async function action(file,label,inputs,expectedSha){
  const workflow=root+'/actions/workflows/'+file+'.yml';
  const list=()=>api(workflow+'/runs?branch=main&event=workflow_dispatch&per_page=25');
  const previous=new Set((await list()).workflow_runs.map(run=>run.id));
  await api(workflow+'/dispatches',{method:'POST',body:{ref:'main',inputs:{...inputs,confirmar:'true'}}});
  const deadline=Date.now()+15*60_000;
  let runId;
  while(Date.now()<deadline){
    if(!runId){
      const matches=(await list()).workflow_runs.filter(run=>!previous.has(run.id)&&run.display_title===label&&
        run.head_sha===expectedSha&&run.actor?.login===owner);
      if(matches.length>1)throw new Error(`Hay varias ejecuciones para ${label}. Revisá Actions antes de seguir.`);
      if(matches[0]){
        runId=matches[0].id;
        console.log(`${label} · ${matches[0].html_url}`);
      }
    }
    if(runId){
      const run=await api(root+'/actions/runs/'+runId);
      if(run.status==='completed'){
        if(run.conclusion!=='success')throw new Error(`${label} terminó con ${run.conclusion}. Se conservan los recursos creados.`);
        return;
      }
    }
    await delay(7000);
  }
  throw new Error(`Agotado el tiempo de espera para ${label}. La ejecución puede seguir activa en Actions.`);
}

const start=await branch();
const stages=await Promise.allSettled([
  action('cvstudio-master-crear-agenda','Fuente privada · '+slug,{slug,titulo:title.trim(),horarios:slots.join('|')},start),
  action('cvstudio-master-provisionar-d1','D1 privada · '+slug,{slug},start),
  action('cvstudio-master-provisionar-r2','R2 privada · '+slug,{slug},start),
]);
const failures=stages.filter(stage=>stage.status==='rejected');
if(failures.length)throw new AggregateError(failures.map(stage=>stage.reason),'Aprovisionamiento incompleto.');
const source=await api('/repos/'+privateRepo);
if(!source.private||source.full_name!==privateRepo)throw new Error('La fuente privada no coincide.');
const [commit]=await api('/repos/'+privateRepo+'/commits?per_page=1');
const {file,entries}=await catalog();
if(Object.hasOwn(entries,slug)||!/^([a-f0-9]{40})$/.test(commit?.sha??''))throw new Error('El catálogo o la referencia de origen requieren revisión.');
entries[slug]={repository:privateRepo,commit:commit.sha,name:title.trim(),persistent:true};
const update=await api(root+'/contents/'+catalogPath,{
  method:'PUT',body:{message:`Incorporar demo persistente ${slug}`,sha:file.sha,branch:'main',
    content:Buffer.from(JSON.stringify(entries,null,2)+'\n').toString('base64')},
});
if((await branch())!==update.commit.sha)throw new Error('main cambió después de actualizar el catálogo. No se inició el despliegue.');
await action('cloudflare-demos','Cloudflare Demos · publicar',{operacion:'publicar',acceso_prueba:'false'},update.commit.sha);
console.log(`Demo publicada y registrada: https://cvstudio.com.ar/demos/${slug}/`);
