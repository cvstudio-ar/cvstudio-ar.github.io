'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {PGlite} = require(process.env.CVSTUDIO_PGLITE_MODULE || '@electric-sql/pglite');

async function verify() {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema cvstudio_brand_private; create schema vault; create schema net; create schema auth; create schema storage;
      grant usage on schema cvstudio_brand_private to authenticated;
      create function auth.uid() returns uuid language sql as 'select null::uuid';
      create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer) returns bigint language sql as 'select 1::bigint';
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
      create table storage.objects(bucket_id text,name text);
      alter table storage.objects enable row level security;
      create table public.cvstudio_brand_log(actor uuid,action text,record_id uuid,kind text);
      create function cvstudio_brand_private.is_owner() returns boolean language sql as 'select coalesce(current_setting(''fixture.owner'',true)=''true'',false)';
      create table vault.decrypted_secrets(name text, decrypted_secret text);
      create function vault.create_secret(token text, label text) returns void language sql as
        'insert into vault.decrypted_secrets values(label,token)';
      create table public.cvstudio_brand_records(id uuid primary key default gen_random_uuid(),kind text,data jsonb,
        created_at timestamptz default now());
      create unique index test_alert_name on public.cvstudio_brand_records((data->>'title')) where kind='alert';
    `);
    const sql = fs.readFileSync(path.join(__dirname,'../docs/supabase/SEGURIDAD_MARCA_MONITOREO.sql'),'utf8');
    await db.exec(sql.replace(/^create extension if not exists pg_(?:cron|net);$/gm,''));
    const rows = async (query,args) => (await db.query(query,args)).rows;
    const target = (await rows("insert into cvstudio_web_targets(hostname) values ('monitor.example') returning id"))[0].id;
    async function finish(state,findings = []) {
      const job = (await rows(`insert into cvstudio_web_checks(target_id, security, scheduled, state)
        values ($1,true,true,'running') returning id`,[target]))[0].id;
      await rows('select cvstudio_brand_private.finish_web($1,$2)',[job,{web:{state,attempts:state==='down'?2:1},
        security:{state:findings.length?'warning':'checked',findings}}]);
    }
    const labels = async()=> (await rows("select data->>'heading' label from cvstudio_brand_records where kind='alert' order by label"))
      .map(row=>row.label);
    const expiry = {code:'tls-expiry',label:'Certificado próximo a vencer',detail:'Ventana de prueba local.'};
    await finish('online',[expiry]);
    await finish('warning',[expiry]);
    await rows("update cvstudio_web_targets set maintenance_until=now()+interval '1 hour' where id=$1",[target]);
    await finish('down',[expiry]);
    assert.deepEqual(await labels(),['Certificado próximo a vencer · monitor.example']);
    await rows("update cvstudio_web_targets set maintenance_until=null where id=$1",[target]);
    await finish('down',[expiry]);
    await finish('down',[expiry]);
    await finish('online',[expiry]);
    assert.deepEqual(new Set(await labels()),new Set([
      'Certificado próximo a vencer · monitor.example','Caída confirmada · monitor.example','Servicio restablecido · monitor.example'
    ]));
    assert.equal((await labels()).length,3);
    assert.equal((await rows("select count(*)::int n from cvstudio_web_checks where state='complete'"))[0].n,6);
    await db.exec(fs.readFileSync(path.join(__dirname,'../docs/supabase/SEGURIDAD_MARCA_CONTROLES.sql'),'utf8'));
    await db.exec(fs.readFileSync(path.join(__dirname,'../docs/supabase/SEGURIDAD_MARCA_CSP_EVALUACION.sql'),'utf8'));
    await db.exec(fs.readFileSync(path.join(__dirname,'../docs/supabase/SEGURIDAD_MARCA_EVIDENCIA_CSP.sql'),'utf8'));
    async function finishControl(state,key='dmarc',label='DMARC ausente o irregular') {
      const job=(await rows("insert into cvstudio_web_checks(target_id,security,scheduled,state) values ($1,true,true,'running') returning id",[target]))[0].id;
      await rows('select cvstudio_brand_private.finish_web($1,$2)',[job,{web:{state:'online'},security:{state,
        controls:{[key]:{state,label,evidence:'Muestra aislada'}}}}]);
    }
    const dmarcAlerts=()=>rows("select data->>'status' status from cvstudio_brand_records where data->>'heading'='DMARC ausente o irregular · monitor.example' order by created_at");
    await finishControl('warning');
    await finishControl('pending');
    await finishControl('warning');
    assert.deepEqual(await dmarcAlerts(),[{status:'Pendiente'}]);
    await finishControl('monitoring');
    assert.deepEqual(await dmarcAlerts(),[{status:'Resuelta'}]);
    assert.ok((await rows("select last_security#>>'{controls,dmarc,resolvedAt}' resolved from cvstudio_web_targets where id=$1",[target]))[0].resolved);
    await finishControl('warning');
    assert.deepEqual(await dmarcAlerts(),[{status:'Resuelta'},{status:'Pendiente'}]);
    const cspAlerts=()=>rows("select data->>'status' status from cvstudio_brand_records where data->>'heading' like 'CSP % · monitor.example' order by created_at");
    await finishControl('warning','csp','CSP no observada');
    await finishControl('monitoring','csp','CSP de aplicación ausente');
    assert.deepEqual(await cspAlerts(),[{status:'Pendiente'}]);
    const evaluated=(await rows("select data from cvstudio_brand_records where data->>'heading'='CSP en evaluación · monitor.example'"))[0];
    assert.match(evaluated.data.notes,/Muestra aislada.*protección|Muestra aislada.*aplicación/);
    await finishControl('ok','csp','CSP de aplicación ausente');
    assert.deepEqual(await cspAlerts(),[{status:'Resuelta'}]);
    assert.ok((await labels()).includes('CSP activa · monitor.example'));
    await finishControl('monitoring','csp','CSP de aplicación ausente');
    await finishControl('monitoring','csp','CSP de aplicación ausente');
    assert.deepEqual(await cspAlerts(),[{status:'Resuelta'},{status:'Pendiente'}]);
    await finishControl('warning','permissions','Permissions-Policy no observada');
    assert.ok((await labels()).includes('Permissions-Policy no observada · monitor.example'));
    await db.exec(fs.readFileSync(path.join(__dirname,'../docs/supabase/CLIENTES_MONITOREO_WEB.sql'),'utf8'));
    const save = (id, payload, cmd='save') => rows('select cvstudio_web_client_save($1,$2,$3) result',[id,payload,cmd]);
    const values = {client:{name:'Control aislado'},site_url:'https://team.example.org/',enabled:true,authorized:true};
    await db.exec('set role authenticated');
    await assert.rejects(save(null,values),{code:'42501'});
    await db.exec("set fixture.owner='true'");
    await assert.rejects(save(null,{...values,site_url:'https://127.0.0.1/'}),{code:'22023'});
    await assert.rejects(save(null,{...values,site_url:'https://example.org/a%0a'}),{code:'22023'});
    const client = (await save(null,values))[0].result.id;
    assert.equal((await rows('select count(*)::int n from cvstudio_web_targets where site_url is not null'))[0].n,1);
    await assert.rejects(rows("select cvstudio_web_project_item($1,null,'access',$2,'save',null)",[client,
      {title:'Panel',status:'Activo',reference:'ID de gestor',password:'fixture'}]),{code:'22023'});
    const item = (await rows("select cvstudio_web_project_item($1,null,'access',$2,'save',null) id",[client,
      {title:'Panel',status:'Activo',reference:'ID de gestor',login:'user@example.org'}]))[0].id;
    await rows("select cvstudio_web_project_item($1,$2,'access','{}','open',1)",[client,item]);
    await rows("select cvstudio_web_project_item($1,null,'reminder',$2,'save',null)",[client,
      {title:'Revisión',status:'Pendiente',due:'2099-01-01',custom:(await rows("select (now() at time zone 'America/Argentina/Buenos_Aires')::date::text date"))[0].date}]);
    await db.exec('reset role');
    await rows('select cvstudio_brand_private.project_reminders()');
    await rows('select cvstudio_brand_private.project_reminders()');
    assert.equal((await rows("select count(*)::int n from cvstudio_brand_records where data->>'heading' like 'Revisión%'"))[0].n,1);
    assert.equal((await rows('select count(*)::int n from cvstudio_brand_log where record_id=$1',[item]))[0].n,2);
    const token=(await rows("select decrypted_secret from vault.decrypted_secrets where name='cvstudio_web_monitor_worker'"))[0].decrypted_secret;
    async function clientFinish(state,attempt=1) {
      let job=(await rows("select id from cvstudio_web_checks where target_id=$1 and state='queued'",[client]))[0]?.id;
      if(!job) job=(await rows("insert into cvstudio_web_checks(target_id,security,scheduled,site_url) values($1,false,true,$2) returning id",[client,values.site_url]))[0].id;
      assert.equal((await rows('select cvstudio_brand_private.claim_web($1,$2) result',[job,token]))[0].result.clientUrl,values.site_url);
      await rows('select cvstudio_brand_private.finish_web($1,$2)',[job,{web:{state,attempts:attempt,apex:{http:state==='down'?503:state==='warning'?403:200,ms:450}}}]);
    }
    await clientFinish('online');
    await clientFinish('warning');
    await clientFinish('down',2);
    await clientFinish('down',2);
    await clientFinish('online');
    assert.deepEqual((await rows("select online,down,warning from cvstudio_web_stats where target_id=$1",[client]))[0],{online:2,down:2,warning:1});
    assert.equal((await rows("select count(*)::int n from cvstudio_web_client_events where target_id=$1 and ended_at is not null",[client]))[0].n,1);
    assert.deepEqual((await rows("select data->>'heading' label from cvstudio_brand_records where data->>'clientTarget'=$1::text and data->>'webCheck' is not null order by label",[client])).map(x=>x.label),
      ['Caída confirmada · Control aislado · team.example.org','Servicio restablecido · Control aislado · team.example.org']);
    await db.exec("set role authenticated;set fixture.owner='false';");
    assert.equal((await rows('select * from cvstudio_web_project_items')).length,0);
    assert.equal((await rows('select * from cvstudio_web_stats')).length,0);
    await db.exec('reset role');
    await db.exec('set role anon');
    await assert.rejects(rows('select * from cvstudio_web_checks'),{code:'42501'});
    await assert.rejects(rows('select cvstudio_web_analyze()'),{code:'42501'});
    console.log('Transiciones, deduplicación, mantenimiento, resultados guardados y acceso anónimo verificados.');
  } finally {await db.close();}
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
