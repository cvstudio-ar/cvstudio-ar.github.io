import project from './proyecto.json';

const limit = 5_000_000;
const budget = 50_000_000;
const supported = new Map([['image/png','.png'],['image/jpeg','.jpg'],['image/webp','.webp'],['application/pdf','.pdf'],['audio/mpeg','.mp3']]);
const json = (value,status=200) => Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
const text = (value,max) => typeof value==='string'?value.trim().slice(0,max):'';
const idFormat = /^[a-f0-9-]{36}$/i;
const dailyFileOperations = {upload:100,read:1000};

async function allowFileOperation(db,kind){
  const result=await db.prepare(`INSERT INTO file_operation_budget(kind,utc_day,used)
    VALUES(?,date('now'),1)
    ON CONFLICT(kind) DO UPDATE SET utc_day=excluded.utc_day,
      used=CASE WHEN file_operation_budget.utc_day=excluded.utc_day THEN file_operation_budget.used+1 ELSE 1 END
    WHERE file_operation_budget.utc_day<>excluded.utc_day OR file_operation_budget.used<?`)
    .bind(kind,dailyFileOperations[kind]).run();
  return result.meta.changes===1;
}

async function authorize(request,env) {
  const supplied = request.headers.get('Authorization')?.replace(/^Bearer /,'');
  if (!supplied || !env.ADMIN_TOKEN || env.ADMIN_TOKEN.length<24 || supplied.length>256) return false;
  const encoded = new TextEncoder();
  const hash = async value => new Uint8Array(await crypto.subtle.digest('SHA-256',encoded.encode(value)));
  const [a,b] = await Promise.all([hash(supplied),hash(env.ADMIN_TOKEN)]);
  return a.reduce((diff,value,index)=>diff|(value^b[index]),0)===0;
}

async function upload(request,env) {
  const type=request.headers.get('content-type');
  const length=Number(request.headers.get('content-length'));
  if (!env.FILES) return json({error:'Almacenamiento no configurado'},503);
  if (!supported.has(type)||!Number.isSafeInteger(length)||length<=0||length>limit) return json({error:'Formato no permitido o archivo mayor a 5 MB'},400);
  const bytes=new Uint8Array(length);
  const reader=request.body?.getReader();
  let offset=0;
  while (reader) {
    const {done,value}=await reader.read();
    if (done) break;
    if (offset+value.length>length) {await reader.cancel();return json({error:'Tamaño inválido'},400);}
    bytes.set(value,offset);offset+=value.length;
  }
  if (offset!==length) return json({error:'Archivo incompleto'},400);
  if (!await allowFileOperation(env.DB,'upload')) return json({error:'Se alcanzó el límite diario de cargas'},429);
  const key=`temp/${crypto.randomUUID()}`;
  const label=`archivo${supported.get(type)}`;
  const quota=await env.DB.prepare('UPDATE usage SET bytes=bytes+? WHERE id=1 AND bytes+?<=?').bind(length,length,budget).run();
  if (!quota.meta.changes) return json({error:'Se alcanzó el límite del proyecto'},413);
  try {
    await env.FILES.put(key,bytes,{httpMetadata:{contentType:type}});
    await env.DB.prepare("INSERT INTO files VALUES(?,?,?,datetime('now','+1 day'))").bind(key.slice(5),label,length).run();
  } catch {
    await env.FILES.delete(key);
    await env.DB.prepare('UPDATE usage SET bytes=bytes-? WHERE id=1').bind(length).run();
    return json({error:'No se pudo completar la carga'},503);
  }
  return json({id:key.slice(5), label},201);
}

async function run(request,env) {
  const url=new URL(request.url), pathname=url.pathname, method=request.method;
  if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  if (method==='GET' && pathname==='/api/project') return json(project);
  if (!env.DB) return json({error:'Base de datos no configurada'},503);
  if (method==='GET' && pathname==='/api/items') return json((await env.DB.prepare('SELECT id,title,body,detail FROM items WHERE published=1 ORDER BY updated_at DESC LIMIT 100').all()).results);
  if (method==='POST' && request.headers.get('Origin')!==url.origin) return json({error:'Origen no autorizado'},403);
  if (method==='POST' && pathname==='/api/inquiries') {
    if (!env.ENABLE_INQUIRIES || env.ENABLE_INQUIRIES!=='true') return json({error:'Recepción deshabilitada'},403);
    const length=Number(request.headers.get('content-length'));
    if (!length||length>2048) return json({error:'Mensaje inválido'},400);
    const input=await request.json();
    const message=text(input.message,600);
    const item=idFormat.test(input.item_id??'')?input.item_id:null;
    if (!message||input.website) return json({error:'Mensaje inválido'},400);
    const result=await env.DB.prepare("INSERT INTO inquiries SELECT ?,?,?,CURRENT_TIMESTAMP WHERE (SELECT COUNT(*) FROM inquiries WHERE created_at>=datetime('now','-1 day'))<100 AND (? IS NULL OR EXISTS(SELECT 1 FROM items WHERE id=? AND published=1))").bind(crypto.randomUUID(),item,message,item,item).run();
    return result.meta.changes?json({ok:true},201):json({error:'No se pudo aceptar la solicitud en este momento'},429);
  }
  if (!pathname.startsWith('/api/admin/')) return json({error:'Ruta inexistente'},404);
  if (!await authorize(request,env)) return json({error:'Acceso requerido'},401);
  if (method==='GET' && pathname==='/api/admin/items') return json((await env.DB.prepare('SELECT * FROM items ORDER BY updated_at DESC LIMIT 100').all()).results);
  if (method==='GET' && pathname==='/api/admin/inquiries') return json((await env.DB.prepare('SELECT * FROM inquiries ORDER BY created_at DESC LIMIT 100').all()).results);
  if (method==='POST' && pathname==='/api/admin/items') {
    const length=Number(request.headers.get('content-length'));
    if (!length||length>4096) return json({error:'Ficha inválida'},400);
    const input=await request.json();
    const title=text(input.title,100), body=text(input.body,900), detail=text(input.detail,140);
    const id=input.id&&idFormat.test(input.id)?input.id:crypto.randomUUID();
    if (!title) return json({error:'Ingresá un título'},400);
    await env.DB.prepare('INSERT INTO items VALUES(?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,detail=excluded.detail,published=excluded.published,updated_at=CURRENT_TIMESTAMP').bind(id,title,body,detail,input.published===true?1:0).run();
    return json({id});
  }
  if (method==='POST' && pathname==='/api/admin/files') return upload(request,env);
  if (method==='GET' && pathname==='/api/admin/files') return json((await env.DB.prepare("SELECT id,label,size,expires_at FROM files WHERE expires_at>CURRENT_TIMESTAMP ORDER BY expires_at DESC LIMIT 100").all()).results);
  const file=/^\/api\/admin\/files\/([a-f0-9-]{36})$/i.exec(pathname);
  if (method==='GET' && file && env.FILES) {
    const record=await env.DB.prepare('SELECT label FROM files WHERE id=? AND expires_at>CURRENT_TIMESTAMP').bind(file[1]).first();
    if (record && !await allowFileOperation(env.DB,'read')) return json({error:'Se alcanzó el límite diario de descargas'},429);
    const object=record && await env.FILES.get(`temp/${file[1]}`);
    if (object) return new Response(object.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="${record.label}"`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  return json({error:'Ruta inexistente'},404);
}

export default {
  async fetch(request,env){try{return await run(request,env);}catch{return json({error:'No se pudo completar la operación'},500);}},
  async scheduled(_event,env){
    if(!env.FILES||!env.DB)return;
    const expired=(await env.DB.prepare('SELECT id,size FROM files WHERE expires_at<=CURRENT_TIMESTAMP LIMIT 100').all()).results;
    for(const file of expired){
      await env.FILES.delete(`temp/${file.id}`);
      await env.DB.batch([env.DB.prepare('UPDATE usage SET bytes=bytes-? WHERE id=1 AND EXISTS(SELECT 1 FROM files WHERE id=?)').bind(file.size,file.id),env.DB.prepare('DELETE FROM files WHERE id=?').bind(file.id)]);
    }
  }
};
