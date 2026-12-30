import {appendFile} from 'node:fs/promises';

// Only reviewed adapters may handle administrative credentials.
const custom = new Map([['marae','marae-panel']]);
export function method(slug, source){
  return custom.get(slug) ?? source.authMethod ??
    (source.profile == null || ['agenda','servicios'].includes(source.profile) ? 'master-v1' : 'unknown');
}

export async function report(slug, stage, message, level='notice'){
  if(!/^[a-z0-9-]+$/.test(slug)) throw Error('Identificador inválido');
  const line=slug+' · '+stage+' · '+message;
  console.log('::'+level+'::'+line);
  if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,'- '+line+'\n');
}

export function required(slug){
  const targets=process.env.CV_RELEASE_TARGETS;
  return targets===undefined || targets.split(',').includes(slug);
}

export function classify(status, receipt){
  if(status===200 && receipt?.verified===true){
    if(receipt.skipped===true)return 'skipped';
    if(receipt.skipped===undefined||receipt.skipped===false)return 'verified';
  }
  return 'error';
}

export async function inspect(entries, verify, log=report){
  let failures=0,blocking=false,attempts=0;
  for(const [slug,source] of entries){
    if(method(slug,source)!=='master-v1'){
      await log(slug,'Bóveda sin validar','Autenticación personalizada o desconocida. Sin adaptador compatible.','warning');
      if(required(slug)&&process.env.CV_RELEASE_TARGETS!==undefined)blocking=true;
      continue;
    }
    attempts++;
    let result;
    try { result=await verify(slug); } catch { result={status:0}; }
    const state=classify(result.status,result.receipt);
    if(state==='verified'){
      await log(slug,'Bóveda verificada','Acceso administrativo confirmado');
    }else if(state==='skipped'){
      await log(slug,'Bóveda sin validar','Comprobación omitida por el servicio','warning');
      if(required(slug)&&process.env.CV_RELEASE_TARGETS!==undefined)blocking=true;
    }else{
      failures++;
      blocking ||= required(slug);
      const code=Number.isInteger(result.status)&&result.status?'HTTP '+result.status:'Sin respuesta válida';
      await log(slug,'Error de verificación de bóveda',code,required(slug)?'error':'warning');
    }
  }
  return blocking || (attempts>0 && failures===attempts);
}
