const accountPattern=/^[0-9a-f]{32}$/i;
const targets={
  d1: {secret:'CLOUDFLARE_D1_PROVISION_TOKEN',path:'/d1/database?per_page=1',name:'Cloudflare D1'},
  r2: {secret:'CLOUDFLARE_R2_PROVISION_TOKEN',path:'/r2/buckets?per_page=1',name:'Cloudflare R2'},
};

export async function validateProvisioning(products, env=process.env, request=fetch) {
  const account=env.CLOUDFLARE_ACCOUNT_ID;
  if (!accountPattern.test(account??'')) throw Error('Falta el identificador de la cuenta Cloudflare.');
  const checks=products.map(product=>{
    const config=targets[product];
    if(!config)throw Error('Producto desconocido.');
    return config;
  });
  return Promise.all(checks.map(async ({secret,path,name})=>{
    const token=env[secret];
    if(!token)return {name,ok:false,message:`Falta configurar ${secret}.`};
    try{
      const response=await request(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`,{
        headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(12000),
      });
      const payload=await response.json().catch(()=>null);
      const ok=response.ok&&payload?.success===true;
      return {name,ok,message:ok?'Lectura confirmada. La creación se verifica por separado.':`La API devolvió HTTP ${response.status}.`};
    }catch{return {name,ok:false,message:'La API no respondió.'};}
  }));
}

if(process.argv[1]?.endsWith('validar-aprovisionamiento.mjs')){
  const result=await validateProvisioning(['d1','r2']);
  for(const item of result) console.log(`${item.name}: ${item.message}`);
  if(result.some(item=>!item.ok))process.exitCode=1;
}
