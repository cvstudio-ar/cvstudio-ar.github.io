import { readFile, writeFile } from 'node:fs/promises';
import { bindingSuffix } from './demos/persistent-agenda.mjs';

const manifest=new URL('./demos/private-agenda-sources.json',import.meta.url);
const configPath=new URL('./demos/wrangler.json',import.meta.url);
const sources=JSON.parse(await readFile(manifest,'utf8'));
const persistent=Object.entries(sources).filter(([,source])=>source.persistent===true);
if(persistent.length){
  const {CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_D1_PROVISION_TOKEN:token}=process.env;
  if(!/^[a-f0-9]{32}$/i.test(account??'')||!token)throw new Error('Se requiere acceso D1 para identificar las bases de las demos persistentes.');
  const config=JSON.parse(await readFile(configPath,'utf8'));
  for(const [slug] of persistent){
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>40)throw new Error('Slug persistente inválido.');
    const name=`cvstudio-demo-${slug}`;
    const reply=await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database?name=${name}`,{
      headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(15000),
    });
    const result=await reply.json().catch(()=>null);
    const records=result?.result?.filter(db=>db.name===name);
    if(!reply.ok||result?.success!==true||records?.length!==1||
       !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(records[0].uuid))throw new Error(`No se confirmó la D1 de ${slug} (HTTP ${reply.status}).`);
    const suffix=bindingSuffix(slug);
    (config.d1_databases??=[]).push({binding:'MASTER_DB_'+suffix,database_name:name,database_id:records[0].uuid});
    (config.r2_buckets??=[]).push({binding:'MASTER_R2_'+suffix,bucket_name:name});
  }
  await writeFile(configPath,JSON.stringify(config,null,2)+'\n');
  console.log('Bindings de almacenamiento preparados para las demos declaradas.');
}
