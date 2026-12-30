import {inspect,method} from './project-checks.mjs';
import { readFile } from 'node:fs/promises';
import { bindingSuffix } from './demos/persistent-agenda.mjs';

const origin='https://cvstudio.com.ar';
const sources=JSON.parse(await readFile(new URL('./demos/private-agenda-sources.json',import.meta.url),'utf8'));
const action=process.argv[2];
if(!['test','vault','verify'].includes(action))throw new Error('Se requiere una operación de verificación o guardado.');
const secrets=action==='verify'?{}:JSON.parse(await readFile(process.env.DEMO_SECRETS_FILE,'utf8'));
const fresh=Object.entries(sources).filter(([slug,source])=>source.persistent&&(action==='verify'||secrets['MASTER_ADMIN_'+bindingSuffix(slug)]));
if(!fresh.length)process.exit(0);

if(action==='verify'){
  const failed=await inspect(fresh,slug=>requestVault({slug,operation:'verify'}));
  if(failed)process.exitCode=1;
}else{
  for(const [slug,source] of fresh){
    if(method(slug,source)!=='master-v1')throw Error('Alta sin adaptador de autenticación compatible: '+slug);
    await provision(slug,source);
  }
}

async function requestVault(payload){
    const issuer=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
    if(issuer.protocol!=='https:')throw new Error('Emisor de GitHub inválido.');
    issuer.searchParams.set('audience','cvstudio-demo-vault');
    const oidc=await fetch(issuer,{headers:{Authorization:`Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}`},
      redirect:'error',signal:AbortSignal.timeout(12000)});
    if(!oidc.ok)throw new Error(`GitHub no emitió la identidad para la bóveda (HTTP ${oidc.status}).`);
    const {value}=await oidc.json();
    const result=await fetch('https://eqepkoegzyqklpxkrkhm.supabase.co/functions/v1/demo-vault-register',{
      method:'POST',headers:{Authorization:`Bearer ${value}`,'Content-Type':'application/json'},
      body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(35000),
    });
    const receipt=await result.json().catch(()=>null);
    return {status:result.status,receipt};
}

async function provision(slug,source){
  const password=secrets['MASTER_ADMIN_'+bindingSuffix(slug)];
  if(action==='vault'){
    const {status,receipt}=await requestVault({slug,password});
    if(status!==200||receipt?.stored!==true||receipt.skipped)throw Error('Guardado sin confirmar para '+slug);
    console.log('Acceso guardado y cifrado verificado para '+slug);
    return;
  }
  const admin=`/demos/${slug}/admin/`;
  const send=(path,method='GET',cookie,body)=>fetch(origin+admin+path,{
    method,body,redirect:'manual',signal:AbortSignal.timeout(15000),
    headers:{'Cache-Control':'no-cache',...(method!=='GET'?{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'}:{}),...(cookie?{Cookie:cookie}:{})},
  });
  const expect=(actual,expected,stage)=>{
    if(actual!==expected)throw new Error(`${slug}: ${stage} no confirmado (${actual}).`);
  };
  const login=async(usuario,clave)=>{
    const response=await send('login/','POST',null,new URLSearchParams({usuario,clave}));
    expect(response.status,303,'ingreso');
    const header=response.headers.get('Set-Cookie');
    if(!header?.includes('HttpOnly; Secure; SameSite=Strict'))throw new Error('Cookie de prueba inválida.');
    return header.split(';',1)[0];
  };
  const adminSession=await login('admin',password);
  const viewer=await login('demo','demo2026');
  if(source.profile==='servicios'){
    const base=origin+`/demos/${slug}/`;
    const api=(path,cookie,method='GET',body,contentType)=>fetch(base+'api/'+path,{
      method,body,redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{Origin:origin,Cookie:cookie,...(contentType?{'Content-Type':contentType}:{})},
    });
    const settings='admin/settings';
    const secondAdmin=await login('admin',password);
    const before=await api(settings,adminSession);
    expect(before.status,200,'lectura de configuración D1');
    const initial=await before.json();
    let fileId;
    try{
      expect((await api(settings,viewer)).status,401,'bloqueo de escritura pública');
      expect((await api('contact',viewer,'POST','{}','application/json')).status,403,'bloqueo de captura pública');
      const changed={...initial,storeName:'CVStudio Master QA'};
      expect((await api(settings,adminSession,'POST',JSON.stringify(changed),'application/json')).status,200,'escritura de configuración D1');
      const saved=await api(settings,secondAdmin);
      expect(saved.status,200,'lectura D1 desde otra sesión');
      expect((await saved.json()).storeName,changed.storeName,'persistencia D1 entre sesiones');
      const bytes=Uint8Array.of(137,80,78,71,13,10,26,10);
      const put=await api('admin/files',adminSession,'POST',bytes,'image/png');
      expect(put.status,201,'escritura R2');
      fileId=(await put.json()).id;
      expect((await api('admin/files/'+fileId,viewer)).status,401,'bloqueo de archivo público');
      const read=await api('admin/files/'+fileId,secondAdmin);
      expect(read.status,200,'lectura R2 autorizada');
      if(!Buffer.from(await read.arrayBuffer()).equals(Buffer.from(bytes)))throw new Error('El archivo releído no coincide.');
      expect((await api('admin/files/'+fileId,adminSession,'DELETE')).status,204,'eliminación R2');
      expect((await api('admin/files/'+fileId,adminSession)).status,404,'ausencia del archivo');
      fileId=undefined;
    }finally{
      if(fileId)await api('admin/files/'+fileId,adminSession,'DELETE').catch(()=>null);
      expect((await api(settings,adminSession,'POST',JSON.stringify(initial),'application/json')).status,200,'restauración de configuración');
      await Promise.allSettled([adminSession,secondAdmin,viewer].map(cookie=>send('salir/','POST',cookie,'')));
    }
    console.log(`Panel real de ${slug}: acceso privado, lectura pública controlada, D1 entre sesiones y operaciones R2 verificados.`);
    return;
  }
  const file='archivo/';
  try{
    expect((await send('cambiar/','POST',viewer,'turno=0')).status,403,'bloqueo de escritura pública');
    expect((await send(file,'GET',viewer)).status,401,'bloqueo de archivo público');
    expect((await send('reiniciar/','POST',adminSession,'')).status,303,'reinicio inicial');
    expect((await send('cambiar/','POST',adminSession,'turno=0')).status,303,'reserva D1');
    const shared=await send('','GET',viewer);
    if(shared.status!==200||!/data-slot="0">Reservado/.test(await shared.text()))throw new Error('No se vio la reserva D1 desde otra sesión.');
    for(const text of ['CVStudio prueba A','CVStudio prueba B']){
      expect((await send(file,'PUT',adminSession,text)).status,204,'escritura R2');
      const read=await send(file,'GET',adminSession);
      expect(read.status,200,'lectura R2');
      if(await read.text()!==text)throw new Error('El archivo releído no coincide.');
    }
    expect((await send(file,'DELETE',adminSession)).status,204,'eliminación R2');
    expect((await send(file,'GET',adminSession)).status,404,'ausencia del archivo');
    console.log(`Panel real de ${slug}: acceso privado, lectura pública controlada, D1 entre sesiones y operaciones R2 verificados.`);
  }finally{
    await Promise.allSettled([send(file,'DELETE',adminSession),send('reiniciar/','POST',adminSession,'')]);
    await Promise.allSettled([send('salir/','POST',adminSession,''),send('salir/','POST',viewer,'')]);
  }
}
