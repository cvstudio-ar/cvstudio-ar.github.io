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
      create schema cvstudio_brand_private; create schema vault;
      create function cvstudio_brand_private.is_owner() returns boolean language sql as 'select false';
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
    await db.exec('set role anon');
    await assert.rejects(rows('select * from cvstudio_web_checks'),{code:'42501'});
    await assert.rejects(rows('select cvstudio_web_analyze()'),{code:'42501'});
    console.log('Transiciones, deduplicación, mantenimiento, resultados guardados y acceso anónimo verificados.');
  } finally {await db.close();}
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
