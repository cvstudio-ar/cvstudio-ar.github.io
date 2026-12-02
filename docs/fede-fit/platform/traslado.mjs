import {spawn} from 'node:child_process';
import {createReadStream,createWriteStream} from 'node:fs';
import {mkdir,readFile,readdir,stat,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';
import path from 'node:path';

const scope=[
  'auth.users','auth.identities','auth.mfa_factors','public.fit_coaches','public.fit_staff','public.fit_students',
  'fit_private.invitations','public.fit_questionnaires','public.fit_assigned_questionnaires','public.fit_notes','public.fit_plans',
  'public.fit_events','public.fit_checkins','public.fit_checkin_private','public.fit_payments','public.fit_notifications',
  'public.fit_commercial_offers','public.fit_collection_settings','fit_private.payment_audit',
  'public.fit_messages','public.fit_chat_settings'
];
const oldBucket='fede-fit-progress';
const mediaBucket='fede-fit-chat';
const command=process.argv[2];
const root=path.resolve(process.argv[3] || '');
const migrationHome=new URL('./supabase/migrations/',import.meta.url);
const slash=value=>value.split('/').map(encodeURIComponent).join('/');
const hash=async file=>{
  const digest=createHash('sha256');
  for await(const chunk of createReadStream(file))digest.update(chunk);
  return digest.digest('hex');
};
function env(name){
  const value=process.env[name];
  if(!value)throw new Error('Falta la variable '+name);
  return value;
}
function connection(prefix) {
  const endpoint=new URL(env(prefix+'_URL')), key=env(prefix+'_KEY');
  if(endpoint.protocol!=='https:' && !['127.0.0.1','localhost'].includes(endpoint.hostname))throw new Error('Se requiere HTTPS.');
  return async (route, options={})=>{
    const headers={apikey:key, ...(!key.startsWith('sb_secret_')?{authorization:'Bearer '+key}:{}), ...options.headers};
    const response=await fetch(new URL('storage/v1/'+route,endpoint),{...options,headers});
    if(!response.ok)throw Object.assign(new Error('Storage devolvió HTTP '+response.status),{status:response.status});
    return response;
  };
}
function processTool(executable,args,dsn,stdout='inherit') {
  return new Promise((resolve,reject)=>{
    const child=spawn(executable,args,{env:{...process.env,PGDATABASE:dsn,PGSSLMODE:'require'},stdio:['ignore',stdout,'inherit'],windowsHide:true});
    child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(new Error(executable+' terminó con código '+code)));
  });
}
function localFile(name) {
  if(!/^objects\/[a-f0-9-]{36}\/(?:[a-f0-9-]{36}\.(?:jpg|jpeg|png|webp)|[a-f0-9-]{36}\/(?:frente|dorso|costado|perfil)\.jpg)$/i.test(name)&&
    !/^objects\/(?:fede-fit-chat\/)?[a-f0-9-]{36}\/chat\/[a-f0-9-]{36}\.(?:jpg|png|webp|mp4|webm|mov|m4a|ogg|wav|mp3|pdf)$/i.test(name))
    throw new Error('Ruta de objeto inesperada.');
  return path.join(root,...name.split('/'));
}
function originOf(name){
  const items=name.split('/');
  return items[1]===mediaBucket?{bucket:mediaBucket,remote:items.slice(2).join('/')}:
    {bucket:oldBucket,remote:items.slice(1).join('/')};
}
async function backup() {
  const dest=await stat(root).catch(()=>null);
  if(dest)throw new Error('Elegí una carpeta de respaldo que todavía no exista.');
  const cwd=path.resolve('.');
  const within=path.relative(cwd,root);
  if(!within.startsWith('..'+path.sep) && !path.isAbsolute(within) && within.split(path.sep)[0]!=='private')
    throw new Error('El respaldo con datos privados debe quedar fuera del repositorio o dentro de private/.');
  const dsn=env('FIT_SOURCE_DB'), storage=connection('FIT_SOURCE');
  await mkdir(root,{recursive:true,mode:0o700});
  const dump=path.join(root,'records.sql');
  await processTool('pg_dump',['--data-only','--no-owner','--no-privileges','--file',dump,
    ...scope.flatMap(table=>['--table',table])],dsn);
  const declared=await readdir(migrationHome);
  const objects=[];
  async function entries(bucket,prefix){
    const all=[];
    for(let offset=0;;offset+=100){
      const reply=await storage('object/list/'+bucket,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({prefix,limit:100,offset,sortBy:{column:'name',order:'asc'}})});
      const rows=await reply.json();
      all.push(...rows);
      if(rows.length<100)return all;
    }
  }
  async function exportObjects(bucket,prefix=''){
    for(const metadata of await entries(bucket,prefix)){
      const remote=prefix?prefix+'/'+metadata.name:metadata.name;
      if(!metadata.id){await exportObjects(bucket,remote);continue;}
      if(!prefix)throw new Error('El bucket tiene objetos sin expediente.');
      const relative='objects/'+(bucket===mediaBucket?mediaBucket+'/':'')+remote, file=localFile(relative);
      await mkdir(path.dirname(file),{recursive:true});
      const response=await storage('object/authenticated/'+bucket+'/'+slash(remote));
      await pipeline(Readable.fromWeb(response.body),createWriteStream(file,{mode:0o600,flags:'wx'}));
      objects.push({path:relative,sha256:await hash(file),mime:response.headers.get('content-type') || 'application/octet-stream'});
    }
  }
  await exportObjects(oldBucket);
  await exportObjects(mediaBucket);
  const manifest={version:1,created:new Date().toISOString(),migrations:declared.filter(file=>file.endsWith('.sql')).sort(),
    records:await hash(dump),objects};
  await writeFile(path.join(root,'manifest.json'),JSON.stringify(manifest,null,2),{mode:0o600,flag:'wx'});
  console.log('Respaldo guardado. Objetos:',objects.length);
}
async function verify() {
  const manifest=JSON.parse(await readFile(path.join(root,'manifest.json'),'utf8'));
  if(manifest.version!==1 || await hash(path.join(root,'records.sql'))!==manifest.records)throw new Error('El volcado no coincide con su hash.');
  const unique=new Set();
  for(const object of manifest.objects){
    if(unique.has(object.path)||await hash(localFile(object.path))!==object.sha256)throw new Error('Un archivo del respaldo no coincide.');
    unique.add(object.path);
  }
  console.log('Respaldo verificado. Objetos:',unique.size);
  return manifest;
}
async function restore(){
  const manifest=await verify();
  const dsn=env('FIT_TARGET_DB');
  const countScript=path.join(root,'records.sql');
  const shield=['-c',"do $$ begin if exists(select 1 from auth.users) or exists(select 1 from public.fit_students) then raise exception 'El destino debe estar vacío'; end if; end $$;"];
  // Commercial backups already contain the coach's catalog, including any hidden or repriced offers.
  const hasOffers=manifest.migrations.some(file=>file.endsWith('_fit_commercial_plans.sql'));
  const offerSeed=state=>hasOffers?['-c','alter table public.fit_coaches '+state+' trigger fit_seed_commercial_offers']:[];
  await processTool('psql',['--no-psqlrc','--single-transaction','--set=ON_ERROR_STOP=1',
    ...shield,'-c','alter table public.fit_checkins disable trigger fit_checkin_notification',
    ...offerSeed('disable'),'--file',countScript,...offerSeed('enable'),
    '-c','alter table public.fit_checkins enable trigger fit_checkin_notification'],dsn);
  console.log('Registros restaurados. Si se interrumpe Storage, retomá con restore-files y el mismo respaldo.');
  await restoreFiles(manifest);
}
async function restoreFiles(verified) {
  const manifest=verified || await verify();
  const storage=connection('FIT_TARGET');
  for(const object of manifest.objects){
    const {bucket,remote}=originOf(object.path);
    try{
      await storage('object/'+bucket+'/'+slash(remote),{
        method:'POST',headers:{'Content-Type':object.mime},body:createReadStream(localFile(object.path)),duplex:'half'
      });
    }catch(error){
      if(error.status!==409 && error.status!==400)throw error;
      const prior=await storage('object/authenticated/'+bucket+'/'+slash(remote));
      const digest=createHash('sha256');
      for await(const chunk of Readable.fromWeb(prior.body))digest.update(chunk);
      if(digest.digest('hex')!==object.sha256)throw new Error('Ya existe un archivo distinto en destino. No se sobrescribió.');
    }
  }
  console.log('Archivos restaurados en el destino dedicado.');
}
try{
  const operations={backup,verify,restore,'restore-files':restoreFiles};
  if(!process.argv[3]||!Object.hasOwn(operations,command))throw new Error('Uso: node traslado.mjs backup|verify|restore|restore-files RUTA');
  await operations[command]();
}catch(error){
  console.error(error.message);
  process.exitCode=1;
}
