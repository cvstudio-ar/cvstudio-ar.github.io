import { randomUUID } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import { validateProvisioning } from './validar-aprovisionamiento.mjs';

export async function provisionR2(slug, env=process.env, request=fetch) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug ?? '') || slug.length > 40) {
    throw new Error('Se requiere un slug nuevo de hasta 40 caracteres.');
  }

  const [access]=await validateProvisioning(['r2'],env,request);
  if(!access.ok)throw new Error(access.message);
  const name=`cvstudio-demo-${slug}`;
  const base=`https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/r2/buckets`;
  const bucket=`/${name}`;
  const object=`${bucket}/objects/qa-${randomUUID()}.txt`;
  const send=(path,method='GET',body,contentType)=>request(base+path,{
    method,body,redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:`Bearer ${env.CLOUDFLARE_R2_PROVISION_TOKEN}`,...(contentType?{'Content-Type':contentType}:{})},
  });
  async function json(path,stage,{method,body}={}){
    const response=await send(path,method,body&&JSON.stringify(body),body&&'application/json');
    const data=await response.json().catch(()=>null);
    if(!response.ok||data?.success!==true)throw new Error(`${stage}: Cloudflare devolvió HTTP ${response.status}.`);
    return data.result;
  }

  // An existing or ambiguous resource is never used for a provisioning check.
  if((await send(bucket)).status!==404)throw new Error('El bucket ya existe o su ausencia no se pudo verificar.');
  const created=await json('','Alta de R2',{method:'POST',body:{name,storage_class:'Standard'}});
  if(created?.name!==name)throw new Error('Cloudflare no confirmó el bucket nuevo esperado.');

  const managed=await json(bucket+'/domains/managed','Consulta de acceso r2.dev');
  const custom=await json(bucket+'/domains/custom','Consulta de dominios del bucket');
  if(managed?.enabled!==false||!Array.isArray(custom?.domains)||custom.domains.length!==0){
    throw new Error('No se pudo confirmar que el bucket carezca de acceso público.');
  }

  let writeAttempted=false;
  try {
    for(const sample of ['CVStudio Master QA A','CVStudio Master QA B']){
      writeAttempted=true;
      const put=await send(object,'PUT',sample,'application/octet-stream');
      if(!put.ok||(await put.json().catch(()=>null))?.success!==true){
        throw new Error(`No se confirmó la escritura del objeto (HTTP ${put.status}).`);
      }
      const get=await send(object);
      if(!get.ok||await get.text()!==sample){
        throw new Error(`No coincidió el objeto leído (HTTP ${get.status}).`);
      }
    }
  }finally{
    if(writeAttempted){
      const deleted=await send(object,'DELETE');
      if(!deleted.ok||(await send(object)).status!==404){
        throw new Error('No se confirmó la eliminación del objeto sintético. Revisá el bucket nuevo.');
      }
    }
  }
  return {bucket:name,expires:access.expires};
}

if(process.argv[1]?.endsWith('aprovisionar-r2.mjs')){
  const result=await provisionR2(process.env.DEMO_PROJECT_SLUG);
  console.log('R2 confirmó bucket privado, escritura, lectura, reemplazo y eliminación. Se conserva el bucket vacío.');
  if(result.expires)console.log(`Vencimiento verificado ${result.expires}`);
  if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,`bucket=${result.bucket}\n`);
  if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,
    `Bucket privado: \x60${result.bucket}\x60. Dos escrituras sintéticas, dos lecturas, eliminación y verificación de ausencia.\n`);
}
