import { appendFile } from 'node:fs/promises';

const owner='cvstudio-ar';
const slugFormat=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const label=value=>typeof value==='string'&&value.trim()&&value.length<=100;
const hash=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);

export async function createDemoSource({slug,title,slots,token,profile='agenda'}, request=fetch){
  if(!slugFormat.test(slug??'')||slug.length>40||!label(title)||!Array.isArray(slots)||
     slots.length>8||!slots.every(label)||!token||!['agenda','servicios'].includes(profile)||
     (profile==='agenda'?slots.length===0:slots.length!==0)){
    throw Error('Se requiere slug, título, perfil válido y un token de GitHub App. Solo agenda recibe horarios.');
  }
  const api=async(path,method,body)=>{
    const response=await request(`https://api.github.com${path}`,{
      method,redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json',
        'Content-Type':'application/json','X-GitHub-Api-Version':'2026-03-10'},
      body:JSON.stringify(body),
    });
    if(!response.ok)throw Error(`GitHub devolvió HTTP ${response.status} en ${method==='POST'?'el alta privada':'la inicialización'}.`);
    return response.json();
  };
  const name=`cvstudio-demo-${slug}`;
  const repository=await api('/user/repos','POST',{
    name,private:true,auto_init:true,description:'Fuente privada de una demo de CVStudio Master.',
  });
  if(repository.full_name!==`${owner}/${name}`||repository.private!==true||repository.visibility!=='private'||
     !['main','master'].includes(repository.default_branch))throw Error('No se confirmó el repositorio privado esperado.');
  const seed=JSON.stringify({slug,title:title.trim(),...(profile==='agenda'?{slots:slots.map(slot=>slot.trim())}:{profile})},null,2)+'\n';
  const result=await api(`/repos/${repository.full_name}/contents/demo.json`,'PUT',{
    message:'Inicializar la fuente demostrativa',branch:repository.default_branch,
    content:Buffer.from(seed).toString('base64'),
  });
  if(!hash(result.commit?.sha))throw Error('GitHub no confirmó el commit de inicialización.');
  return {repository:repository.full_name,commit:result.commit.sha,name:title.trim()};
}

async function verifyDemoSource({slug,commit,token},request=fetch){
  if(!slugFormat.test(slug??'')||slug.length>40||!hash(commit)||!token)throw Error('Falta la referencia de lectura.');
  const url=`https://api.github.com/repos/${owner}/cvstudio-demo-${slug}/contents/demo.json?ref=${commit}`;
  const options={redirect:'error',signal:AbortSignal.timeout(15000)};
  const publicResponse=await request(url,options);
  if(publicResponse.status!==404)throw Error(`GitHub no confirmó el aislamiento público (HTTP ${publicResponse.status}).`);
  const privateResponse=await request(url,{...options,headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github.raw+json'}});
  if(!privateResponse.ok)throw Error(`Falló la lectura con el token temporal (HTTP ${privateResponse.status}).`);
  const descriptor=await privateResponse.json();
  if(descriptor.slug!==slug||!label(descriptor.title)||
    (descriptor.profile!=='servicios'&&(!Array.isArray(descriptor.slots)||!descriptor.slots.length)))
    throw Error('La fuente leída no coincide con el proyecto creado.');
}

if(process.argv[1]?.endsWith('crear-repo-demo.mjs')){
  const slug=process.env.DEMO_NEW_SLUG;
  const token=process.env.DEMO_APP_TOKEN;
  if(process.argv[2]==='verificar'){
    await verifyDemoSource({slug,commit:process.env.DEMO_SOURCE_COMMIT,token});
    console.log('Fuente privada verificada con un token nuevo de solo lectura y sin clave SSH.');
  }else{
    const slots=(process.env.DEMO_NEW_SLOTS||'').split('|').map(value=>value.trim()).filter(Boolean);
    const source=await createDemoSource({slug,title:process.env.DEMO_NEW_TITLE,slots,token,profile:process.env.DEMO_NEW_PROFILE||'agenda'});
    console.log(`Repositorio privado y commit inicial confirmados para ${slug}.`);
    if(process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT,
      `repository=${source.repository.split('/')[1]}\ncommit=${source.commit}\n`);
    if(process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,
      `### Fuente para el catálogo central\n\n\`\`\`json\n${JSON.stringify({[slug]:source},null,2)}\n\`\`\`\n`);
  }
}
