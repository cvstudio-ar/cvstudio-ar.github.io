const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createServer}=require('node:http');
const {chromium,devices}=require(process.env.FIT_PLAYWRIGHT || 'playwright');

const root=path.resolve('fede-aguirre/editor');
const output=path.resolve(process.env.FIT_QA_OUTPUT || 'private/fede-fit/platform-build');
const publicUrl=process.env.FIT_QA_URL;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp'};
const submit=(page,name)=>page.getByRole('button',{name,exact:true}).click();
const form=(page,id)=>page.locator('form[data-form="'+id+'"]');
const nav=(page,label)=>page.getByRole('navigation').getByRole('button',{name:label,exact:true}).click();
const fill=(loc,name,value)=>loc.locator('[name="'+name+'"]').fill(value);
const success=(page,text)=>page.getByRole('status').getByText(text,{exact:false}).waitFor();
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires'}).format(new Date());

async function main(){
  const creds=JSON.parse(await fs.readFile(path.join(output,'fixture.json'),'utf8'));
  const introUrl='plataforma/invitacion/';
  const trainerUrl='plataforma/entrenador/';
  const studentUrl='plataforma/alumno/';
  const server=createServer(async(req,res)=>{
    try{
      const part=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const prefix='/fede-aguirre/editor/';
      if(!part.startsWith(prefix))return res.writeHead(404).end();
      const pathname=part.slice(prefix.length);
      const file=path.resolve(root,pathname.endsWith('/')||pathname===''?pathname+'index.html':pathname);
      if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
      res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'}).end(await fs.readFile(file));
    }catch{res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const site=publicUrl || 'http://127.0.0.1:'+server.address().port+'/fede-aguirre/editor/';
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.FIT_CHROME || undefined});
    const coach=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
    const coach2=await browser.newPage({viewport:{width:1440,height:900}});
    const a=await browser.newPage({...devices['Pixel 7'],acceptDownloads:true});
    const b=await browser.newPage({...devices['Pixel 7']});
    const faults=[];
    for(const page of [coach,coach2,a,b]) page.on('pageerror',error=>faults.push(error.message));
    const login=async(page,route,credentials,button='Ingresar')=>{
      await page.goto(route);
      await fill(page,'email',credentials.email);await fill(page,'password',credentials.password);
      await submit(page,button);
    };
    async function client(page,action,params={}){
      return page.evaluate(async ({action,params})=>{
        const {db}=await import(new URL('../api.js',location.href).href);
        if(action==='select')return db.from(params.table).select('*').eq(params.column,params.value);
        if(action==='update')return db.from(params.table).update(params.patch).eq('id',params.id).select('id');
        if(action==='insert')return db.from(params.table).insert(params.row).select('id');
        if(action==='rpc')return db.rpc(params.name,params.body);
        if(action==='storage')return db.storage.from('fede-fit-progress').download(params.path).then(({data,error})=>({data:!!data,error:!!error}));
      },{action,params});
    }
    await login(coach,site,creds.coach);
    await coach.waitForURL('**/plataforma/entrenador/');
    await coach.getByRole('heading',{name:'Panel del entrenador'}).waitFor();
    async function createInvite(email){
      await nav(coach,'Solicitudes');
      const f=form(coach,'invite');
      await fill(f,'email',email);
      await fill(f,'phone','5491100000000');
      await submit(coach,'Generar invitación');
      const invite=await coach.locator('#invitationResult article>a').getAttribute('href');
      assert.match(invite,/#invitacion=[a-f0-9]{64}$/);
      assert.match(await coach.getByRole('link',{name:'Preparar mensaje en WhatsApp'}).getAttribute('href'),/^https:\/\/wa\.me\//);
      await submit(coach,'Marcar como enviada');
      await success(coach,'Marcaste la invitación');
      return invite;
    }
    async function onboard(page,invite,credentials,name){
      await login(page,invite,credentials,'Crear cuenta');
      await page.getByRole('heading',{name:'Tu punto de partida'}).waitFor();
      await fill(page,'name',name);await fill(page,'phone','5491100000000');
      await page.locator('[name="model"]').selectOption('femenino');
      await submit(page,'Siguiente');await fill(page,'goal','Dato ficticio');
      await submit(page,'Siguiente');await fill(page,'weight','70');
      await submit(page,'Siguiente');await page.locator('[name="consent"]').check();
      await submit(page,'Enviar cuestionario');
      await page.getByRole('heading',{name:'Cuestionario recibido'}).waitFor();
    }
    let aid,bid,training;
    if(!publicUrl){
      if(!process.argv.includes('--resume')){
      const inviteA=await createInvite(creds.a.email),inviteB=await createInvite(creds.b.email);
      await a.goto(inviteA);
      const mismatch=await a.evaluate(async ({email,password,token})=>{
        const {db}=await import(new URL('../api.js',location.href).href);
        const {error}=await db.functions.invoke('fit-activate',{body:{email,password,token}});
        return error?.context?.status;
      },{...creds.b,token:inviteA.split('=')[1]});
      assert.equal(mismatch,403);
      await onboard(a,inviteA,creds.a,'Alumna Ficticia A');
      await onboard(b,inviteB,creds.b,'Alumna Ficticia B');
      const reuse=await client(a,'rpc',{name:'fit_submit_invite',body:{p_token:inviteA.split('=')[1],p_answers:{},p_consent:true}});
      assert.equal(reuse.error.code,'42501');
      await coach.reload();
      await nav(coach,'Solicitudes');
      await coach.locator('#workspace article').filter({hasText:creds.a.email}).getByRole('button',{name:'Aceptar y crear expediente'}).click();
      await success(coach,'Solicitud aceptada');
      await nav(coach,'Solicitudes');
      await coach.locator('#workspace article').filter({hasText:creds.b.email}).getByRole('button',{name:'Aceptar y crear expediente'}).click();
      await coach.locator('#studentPicker option').filter({hasText:'Alumna Ficticia B'}).waitFor({state:'attached'});
      }else{
        await login(a,site+studentUrl,creds.a);
        await login(b,site+studentUrl,creds.b);
        await a.getByRole('heading',{name:'Alumna Ficticia A'}).waitFor();
        await b.getByRole('heading',{name:'Alumna Ficticia B'}).waitFor();
      }
      aid=(await client(coach,'select',{table:'fit_students',column:'email',value:creds.a.email})).data[0].id;
      bid=(await client(coach,'select',{table:'fit_students',column:'email',value:creds.b.email})).data[0].id;
      if(!process.argv.includes('--verify-existing')){
      for(const [id,member,name] of [[aid,creds.a,'Alumna Ficticia A'],[bid,creds.b,'Alumna Ficticia B']]){
        await coach.locator('#studentPicker').selectOption(id);
        await nav(coach,'Alumnos');
        await coach.locator('#workspace').getByText(member.email,{exact:true}).waitFor();
        await fill(form(coach,'profile'),'name',name);
        await form(coach,'profile').locator('[name="state"]').selectOption('active');
        if(id===aid){
          await form(coach,'profile').locator('[name="allow"]').check();
          await form(coach,'profile').locator('[name="photos"]').check();
        }
        await submit(coach,'Guardar expediente');
        await success(coach,'Cambios guardados');
        await form(coach,'profile').waitFor();
      }
      await coach.locator('#studentPicker').selectOption(aid);
      await nav(coach,'Entrenamiento');
      await submit(coach,'Crear plan');
      await fill(coach,'title','Rutina QA');
      const inner=coach.frameLocator('iframe[title="Editor privado de rutina"]');
      await inner.locator('#exerciseSelect').waitFor();
      await coach.waitForFunction(()=>parseFloat(document.querySelector('.routine-frame')?.style.height)>600);
      assert.equal(await inner.locator('body').evaluate(el=>el.scrollHeight<=innerHeight+2 && el.scrollWidth<=innerWidth+2),true);
      await inner.locator('#search').fill('bench press');
      const gymOption=await inner.locator('#exerciseSelect option').filter({hasText:/Press de banca con barra/}).first().getAttribute('value');
      await inner.locator('#exerciseSelect').selectOption(gymOption);
      await submit(coach,'Guardar y asignar');
      await coach.getByRole('heading',{name:'Rutina QA'}).waitFor();
      await nav(coach,'Alimentación');await submit(coach,'Crear plan');
      await fill(coach,'title','Alimentación QA');await fill(coach,'professional','Profesional ficticio');
      await coach.locator('.nutrition-day').first().getByRole('button',{name:'Agregar comida'}).click();
      await fill(coach,'meal','Desayuno de prueba');await fill(coach,'food','Alimento ficticio');
      await fill(coach,'quantity','1');await fill(coach,'unit','porción');
      await submit(coach,'Guardar y asignar');
      await coach.getByRole('heading',{name:'Alimentación QA'}).waitFor();
      await nav(coach,'Suplementación');await submit(coach,'Crear plan');
      await fill(coach,'title','Suplementación QA');await submit(coach,'Agregar suplemento');
      await fill(coach,'name','Registro ficticio');await fill(coach,'amount','Indicación de prueba');
      await submit(coach,'Guardar y asignar');
      await coach.getByRole('heading',{name:'Suplementación QA'}).waitFor();
      await nav(coach,'Calendario');
      const calendar=form(coach,'schedule');
      await fill(calendar,'title','Control QA');
      await fill(calendar,'when',today()+'T20:00');
      await calendar.locator('[name="pattern"]').selectOption('fortnightly');
      await fill(calendar,'count','3');await calendar.locator('[name="reminder"]').check();
      await submit(coach,'Agendar');
      await success(coach,'Cambios guardados');
      const ev=await client(coach,'select',{table:'fit_events',column:'student_id',value:aid});
      assert.equal(ev.data.length,3);
      console.log('Entrenador: dos invitaciones, solicitudes recibidas, expedientes, tres planes y recurrencia.');
      }
    }else{
      aid=(await client(coach,'select',{table:'fit_students',column:'email',value:creds.a.email})).data[0].id;
      bid=(await client(coach,'select',{table:'fit_students',column:'email',value:creds.b.email})).data[0].id;
    }
    if(publicUrl){
      await login(a,site+studentUrl,creds.a);
      await login(b,site+studentUrl,creds.b);
    }else if(!process.argv.includes('--resume')){
      await a.goto(site+studentUrl);await b.goto(site+studentUrl);
    }
    await a.getByRole('heading',{name:'Alumna Ficticia A'}).waitFor();
    await b.getByRole('heading',{name:'Alumna Ficticia B'}).waitFor();
    await nav(a,'Entrenamiento');
    await a.getByRole('heading',{name:'Rutina QA'}).waitFor();
    await a.locator('article').filter({hasText:'Rutina QA'}).getByRole('button',{name:'Ver / PDF'}).click();
    await a.locator('.training-grid img').first().evaluate(el=>el.decode());
    assert.match(await a.locator('.training-grid img').first().getAttribute('src'),/femenino.*webp$/);
    const pdf=a.waitForEvent('download');
    await submit(a,'Descargar día en PDF A4');
    await (await pdf).saveAs(path.join(output,'rutina-'+(publicUrl?'publica':'local')+'.pdf'));
    for(const [section,title,filename] of [['Alimentación','Alimentación QA','alimentacion'],['Suplementación','Suplementación QA','suplementacion']]){
      await nav(a,section);
      await a.locator('article').filter({hasText:title}).getByRole('button',{name:'Ver / PDF'}).click();
      await a.evaluate(()=>{window.print=()=>{};});
      await a.getByRole('button',{name:/PDF A4/}).click();
      await a.locator('.print-sheet').waitFor({state:'attached'});
      await a.emulateMedia({media:'print'});
      assert.match(await a.locator('.print-sheet').textContent(),new RegExp(title));
      await a.pdf({path:path.join(output,filename+'-'+(publicUrl?'publica':'local')+'.pdf'),preferCSSPageSize:true,printBackground:true});
      await a.evaluate(()=>dispatchEvent(new Event('afterprint')));
      await a.emulateMedia({media:'screen'});
    }
    if(!publicUrl){
      await nav(a,'Evolución');
      const existing=await client(a,'select',{table:'fit_checkins',column:'student_id',value:aid});
      if(!existing.data.length){
        await fill(a,'weight','71.2');await fill(a,'adherence','95');
        await submit(a,'Guardar control');
        await success(a,'Registro guardado');
      }
      if(!await a.getByRole('button',{name:'Ver foto privada'}).count()){
        const sample=await a.evaluate(()=>{
          const canvas=document.createElement('canvas');
          canvas.width=32;canvas.height=32;
          const context=canvas.getContext('2d');
          context.fillStyle='#709a33';context.fillRect(0,0,32,32);
          return canvas.toDataURL('image/png').split(',')[1];
        });
        const bytes=Buffer.from(sample,'base64');
        await a.locator('[name="image"]').setInputFiles({name:'ficticia.png',mimeType:'image/png',buffer:bytes});
        await submit(a,'Subir foto privada');
        await a.locator('#status').waitFor({state:'visible'});
        assert.match(await a.locator('#status').textContent(),/Registro guardado/);
      }
      await a.getByRole('button',{name:'Ver foto privada'}).waitFor();
    }
    assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    const assignments=await client(a,'select',{table:'fit_plans',column:'student_id',value:aid});
    training=assignments.data.find(x=>x.kind==='training');
    assert.equal(assignments.data.length,3);
    assert.equal(aid!==bid,true);
    for(const table of ['fit_plans','fit_events','fit_checkins','fit_questionnaires']){
      const foreign=await client(b,'select',{table,column:'student_id',value:aid});
      assert.deepEqual(foreign.data,[]);
    }
    const deniedEdit=await client(a,'update',{table:'fit_plans',id:training.id,patch:{title:'No autorizado'}});
    assert.equal(deniedEdit.error.code,'42501');
    const deniedRecord=await client(b,'insert',{table:'fit_checkins',row:{student_id:aid,adherence:1}});
    assert.equal(deniedRecord.error.code,'42501');
    const deniedOwn=await client(b,'insert',{table:'fit_checkins',row:{student_id:bid,adherence:1}});
    assert.equal(deniedOwn.error.code,'42501');
    const checks=await client(a,'select',{table:'fit_checkins',column:'student_id',value:aid});
    assert.equal(checks.data[0].weight,71.2);
    await login(coach2,site+trainerUrl,creds.coach2);
    await coach2.getByRole('heading',{name:'Panel del entrenador'}).waitFor();
    const foreignStudent=await client(coach2,'select',{table:'fit_students',column:'id',value:aid});
    assert.deepEqual(foreignStudent.data,[]);
    if(!publicUrl){
      await nav(coach,'Datos y respaldos');
      const download=coach.waitForEvent('download');
      await submit(coach,'Descargar respaldo');
      await (await download).saveAs(path.join(output,'backup-fixture.json'));
      const backup=JSON.parse(await fs.readFile(path.join(output,'backup-fixture.json'),'utf8'));
      assert.equal(backup.data.fit_students.length,2);
      assert.equal(backup.data.fit_plans.length,3);
      assert.equal(backup.photos.length,1);
      assert.equal((await client(b,'storage',{path:backup.photos[0].path})).error,true);
      assert.equal((await client(a,'storage',{path:backup.photos[0].path})).data,true);
      await fs.writeFile(path.join(output,'ids.json'),JSON.stringify({aid,bid,photo:backup.photos[0].path}));
    }
    await coach.screenshot({path:path.join(output,(publicUrl?'publico':'local')+'-entrenador.png'),fullPage:true});
    await nav(a,'Hoy');await a.screenshot({path:path.join(output,(publicUrl?'publico':'local')+'-alumno.png'),fullPage:true});
    assert.deepEqual(faults,[]);
    console.log('Portal: móvil, PDF A4, solo lectura de planes, RLS entre dos alumnos y dos entrenadores.');
    if(!publicUrl)console.log('Respaldo verificado con datos y una foto privada.');
  }finally{if(browser)await browser.close();server.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
