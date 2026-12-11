import { copyFile, mkdtemp, mkdir, writeFile, appendFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { validateProvisioning } from './validar-aprovisionamiento.mjs';

const run=promisify(execFile);
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const slug=process.env.DEMO_PROJECT_SLUG;
const wrangler=process.argv[2];
if(!slugPattern.test(slug??'')||slug.length>40||!wrangler)throw Error('Se requiere un slug válido y Wrangler.');
const [access]=await validateProvisioning(['d1']);
if(!access.ok)throw Error(access.message);
const account=process.env.CLOUDFLARE_ACCOUNT_ID;
const token=process.env.CLOUDFLARE_D1_PROVISION_TOKEN;
const base=`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database`;
const name=`cvstudio-demo-${slug}`;

async function api(path,body,stage){
  const response=await fetch(base+path,{
    method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
    body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000),
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data?.success)throw Error(`${stage} no confirmado (HTTP ${response.status}). No se reutilizó ninguna base existente.`);
  return data.result;
}

const created=await api('',{name},'Alta de D1');
const id=created?.uuid;
if(created?.name!==name||!uuid.test(id??''))throw Error('Cloudflare no devolvió la base nueva esperada.');
console.log('Cloudflare creó una base D1 dedicada.');

const output=await mkdtemp(join(tmpdir(),'cvstudio-d1-project-'));
const config=join(output,'wrangler.json');
await mkdir(join(output,'migrations'));
await copyFile(new URL('./plantilla/migrations/0001_baseline.sql',import.meta.url),join(output,'migrations','0001_baseline.sql'));
await writeFile(join(output,'worker.mjs'),"export default {fetch(_request,env){return env.DB.prepare('SELECT 1').first().then(result=>Response.json(result));}};\n");
await writeFile(config,JSON.stringify({name:'cvstudio-master-d1-check',main:'worker.mjs',compatibility_date:'2026-12-10',
  workers_dev:false,preview_urls:false,d1_databases:[{binding:'DB',database_name:name,database_id:id}]},null,2)+'\n');
const env={...process.env,CLOUDFLARE_API_TOKEN:token};
try{
  await run(wrangler,['d1','migrations','apply','DB','--remote','--config',config],{env,timeout:100000});
  await run(wrangler,['deploy','--config',config,'--dry-run'],{env,timeout:60000});
}catch{throw Error('La D1 nueva existe, pero Wrangler no confirmó la migración o la compilación local del binding.');}
console.log('Migración remota aplicada y binding DB compilado en un ensayo sin publicar.');

async function query(sql,params){
  const result=await api(`/${id}/query`,{sql,params},'Consulta de la D1 nueva');
  if(!Array.isArray(result)||result.length!==1||result[0].success!==true)throw Error('D1 no confirmó la consulta de prueba.');
  return result[0].results;
}
const marker=randomUUID();
await query("insert into items(id,title,body,detail,published) values(?,?,'Dato sintético','',0)",[marker,'CVStudio Master QA']);
const [record]=await query('select title,published from items where id=?',[marker]);
if(record?.title!=='CVStudio Master QA'||record.published!==0)throw Error('No se verificó el dato persistido en una segunda llamada.');
console.log('Persistencia real confirmada mediante dos consultas distintas. Ningún Worker se publicó.');
if(access.expires)console.log(`Vencimiento verificado ${access.expires}`);
if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,`Base dedicada: \`${name}\`\n\nMigración remota, compilación del binding y persistencia verificadas.\n`);
