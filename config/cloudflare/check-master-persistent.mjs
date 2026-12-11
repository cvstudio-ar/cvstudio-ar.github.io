import { readFile } from 'node:fs/promises';
import { bindingSuffix } from './demos/persistent-agenda.mjs';

const origin='https://cvstudio.com.ar';
const sources=JSON.parse(await readFile(new URL('./demos/private-agenda-sources.json',import.meta.url),'utf8'));
const action=process.argv[2];
if(!['test','vault','verify'].includes(action))throw new Error('Se requiere una operación de verificación o guardado.');
const secrets=action==='verify'?{}:JSON.parse(await readFile(process.env.DEMO_SECRETS_FILE,'utf8'));
const fresh=Object.entries(sources).filter(([slug,source])=>source.persistent&&(action==='verify'||secrets['MASTER_ADMIN_'+bindingSuffix(slug)]));
if(!fresh.length)process.exit(0);

for(const [slug] of fresh){
  const password=secrets['MASTER_ADMIN_'+bindingSuffix(slug)];
  if(action==='vault'||action==='verify'){
    const issuer=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
    if(issuer.protocol!=='https:')throw new Error('Emisor de GitHub inválido.');
    issuer.searchParams.set('audience','cvstudio-demo-vault');
    const oidc=await fetch(issuer,{headers:{Authorization:`Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}`},
      redirect:'error',signal:AbortSignal.timeout(12000)});
    if(!oidc.ok)throw new Error(`GitHub no emitió la identidad para la bóveda (HTTP ${oidc.status}).`);
    const {value}=await oidc.json();
    const result=await fetch('https://eqepkoegzyqklpxkrkhm.supabase.co/functions/v1/demo-vault-register',{
      method:'POST',headers:{Authorization:`Bearer ${value}`,'Content-Type':'application/json'},
      body:JSON.stringify(action==='verify'?{slug,operation:'verify'}:{slug,password}),redirect:'error',signal:AbortSignal.timeout(35000),
    });
    const receipt=await result.json().catch(()=>null);
    if(!result.ok||receipt?.[action==='verify'?'verified':'stored']!==true)throw new Error(`Bóveda sin confirmación para ${slug} (HTTP ${result.status}).`);
    if(receipt.skipped)continue;
    console.log(action==='verify'?`Credencial cifrada recuperada y validada en el panel para ${slug}.`:`Acceso guardado y cifrado verificado para ${slug}.`);
    continue;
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
