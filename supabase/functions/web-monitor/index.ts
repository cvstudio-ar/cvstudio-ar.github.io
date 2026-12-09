import {run} from './probe.mjs';

const base=Deno.env.get('SUPABASE_URL')!;
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
async function rpc(name:string,body:Record<string,unknown>) {
  const response=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',
    headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body),
    signal:AbortSignal.timeout(8000)});
  if(!response.ok) throw new Error('Database returned '+response.status);
  const data=await response.text();
  return data?JSON.parse(data):null;
}
Deno.serve(async req=>{
  const token=req.headers.get('x-monitor-token');
  if(req.method!=='POST'||!token||!/^[0-9a-f-]{72}$/.test(token)) return new Response('Unauthorized',{status:401});
  try {
    const raw=await req.text();
    if(raw.length>130) return new Response('Invalid',{status:400});
    const {id}=JSON.parse(raw);
    if(typeof id!=='string'||!/^[0-9a-f-]{36}$/.test(id)) return new Response('Invalid',{status:400});
    const target=await rpc('cvstudio_web_claim',{job:id,token});
    if(!target) return new Response('Not authorized or no work',{status:403});
    const result=await run(target);
    await rpc('cvstudio_web_finish',{job:id,payload:result});
    return new Response('Completed');
  } catch(error) {
    console.error('Web monitor job failed:',error instanceof Error?error.message:'unknown');
    return new Response('Job could not be completed',{status:502});
  }
});
