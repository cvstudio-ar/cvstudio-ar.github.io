export const bindingSuffix=slug=>slug.replaceAll('-','_').toUpperCase();
const encoder=new TextEncoder();
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const objectKey='private/panel.txt';
const fileLimit=4096;
const responseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};

export function resources(env,slug){
  const suffix=bindingSuffix(slug);
  return {db:env['MASTER_DB_'+suffix],bucket:env['MASTER_R2_'+suffix],token:env['MASTER_ADMIN_'+suffix]};
}

export async function matchesAdmin(provided,expected){
  if(!tokenPattern.test(provided??'')||!tokenPattern.test(expected??''))return false;
  const [a,b]=await Promise.all([provided,expected].map(value=>crypto.subtle.digest('SHA-256',encoder.encode(value))));
  const right=new Uint8Array(b);
  return new Uint8Array(a).reduce((diff,value,index)=>diff|(value^right[index]),0)===0;
}

export async function slots(db){
  const rows=(await db.prepare("SELECT detail FROM items WHERE id LIKE 'agenda-slot-%' AND published=1 LIMIT 8").all()).results;
  return rows.map(row=>Number(row.detail)).filter(index=>Number.isInteger(index)&&index>=0&&index<8);
}

export async function toggleSlot(db,index){
  await db.prepare("INSERT INTO items(id,title,body,detail,published) VALUES(?,'Agenda QA','',?,1) ON CONFLICT(id) DO UPDATE SET published=1-items.published")
    .bind('agenda-slot-'+index,String(index)).run();
}

export async function panelFile(request,{db,bucket},authorized){
  if(!authorized)return new Response(null,{status:401,headers:responseHeaders});
  const limits={GET:1000,PUT:100,DELETE:100};
  const budget=limits[request.method];
  if(!budget)return new Response(null,{status:405,headers:responseHeaders});
  const kind=request.method==='GET'?'read':'upload';
  const count=await db.prepare(`INSERT INTO file_operation_budget(kind,utc_day,used) VALUES(?,date('now'),1)
    ON CONFLICT(kind) DO UPDATE SET utc_day=excluded.utc_day,
      used=CASE WHEN file_operation_budget.utc_day=excluded.utc_day THEN file_operation_budget.used+1 ELSE 1 END
    WHERE file_operation_budget.utc_day<>excluded.utc_day OR file_operation_budget.used<?`).bind(kind,budget).run();
  if(!count.meta.changes)return new Response(null,{status:429,headers:responseHeaders});
  if(request.method==='GET'){
    const file=await bucket.get(objectKey);
    return file?new Response(file.body,{headers:{...responseHeaders,'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="prueba.txt"'}})
      :new Response(null,{status:404,headers:responseHeaders});
  }
  if(request.method==='DELETE'){
    await bucket.delete(objectKey);
    return new Response(null,{status:204,headers:responseHeaders});
  }
  const reader=request.body?.getReader();
  if(!reader)return new Response(null,{status:400,headers:responseHeaders});
  const buffer=new Uint8Array(fileLimit);
  let size=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if(size+value.length>fileLimit){
      await reader.cancel();
      return new Response(null,{status:413,headers:responseHeaders});
    }
    buffer.set(value,size);size+=value.length;
  }
  if(!size)return new Response(null,{status:400,headers:responseHeaders});
  await bucket.put(objectKey,buffer.slice(0,size),{httpMetadata:{contentType:'text/plain'}});
  return new Response(null,{status:204,headers:responseHeaders});
}
