'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { PGlite } = require(process.env.CVSTUDIO_PGLITE_MODULE || '@electric-sql/pglite');

async function verify() {
  const db = new PGlite();
  const [owner, collaborator, ownerSession, collaboratorSession, doc] = [1,2,3,4,5].map(i => '00000000-0000-4000-8000-00000000000' + i);
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth; create schema storage;
      create table auth.users(id uuid primary key);
      create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
      grant usage on schema auth,storage to anon,authenticated;
      create function auth.jwt() returns jsonb language sql stable as 'select current_setting(''request.jwt.claims'',true)::jsonb';
      create function auth.uid() returns uuid language sql stable as 'select (auth.jwt()->>''sub'')::uuid';
      create schema private;
      create function private.cvstudio_is_owner() returns boolean language sql stable
      as 'select coalesce(auth.uid()::text in (''${owner}'',''${collaborator}''),false)';
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(bucket_id text not null,name text not null,primary key(bucket_id,name));
      alter table storage.objects enable row level security;
      grant select,insert,update,delete on storage.objects to anon,authenticated;
      create policy existing_policy on storage.objects to anon,authenticated using (true) with check (true);
      insert into auth.users values ('${owner}'),('${collaborator}');
      insert into auth.sessions values ('${ownerSession}','${owner}',null),('${collaboratorSession}','${collaborator}',null);
      insert into storage.objects values ('existing-bucket','existing-object');
    `);
    await db.exec(fs.readFileSync(path.join(__dirname, '../docs/supabase/SEGURIDAD_MARCA_PRIVADA.sql'), 'utf8'));
    await db.exec(fs.readFileSync(path.join(__dirname, '../docs/supabase/SEGURIDAD_MARCA_SEGUIMIENTO_INPI.sql'), 'utf8'));
    await db.exec(fs.readFileSync(path.join(__dirname, '../docs/supabase/SEGURIDAD_MARCA_IMPORTACION_INPI.sql'), 'utf8'));
    await db.exec(fs.readFileSync(path.join(__dirname, '../docs/supabase/SEGURIDAD_MARCA_FORMATO_PORTAL.sql'), 'utf8'));
    await db.query('insert into cvstudio_brand_private.administrators values ($1)', [owner]);
    async function claims(role, user, session) {
      await db.exec('reset role; set role ' + role);
      await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub:user, session_id:session })]);
    }
    async function rows(sql, params) {
      return (await db.query(sql, params)).rows;
    }
    const queryVault = "select * from storage.objects where bucket_id='cvstudio-marca-privada'";
    const alertCount = "select count(*)::int as total from cvstudio_brand_records where kind='alert'";
    await claims('anon', null, null);
    await assert.rejects(rows('select * from cvstudio_brand_records'), { code:'42501' });
    assert.equal((await rows('select * from storage.objects')).length, 1);
    await claims('authenticated', collaborator, collaboratorSession);
    assert.equal((await rows('select cvstudio_brand_access() as allowed'))[0].allowed, false);
    await assert.rejects(rows("insert into cvstudio_brand_records(kind,data) values ('brand',$1)", [{ title:'Prueba' }]), { code:'42501' });
    await claims('authenticated', owner, ownerSession);
    assert.equal((await rows('select cvstudio_brand_access() as allowed'))[0].allowed, true);
    await rows("insert into cvstudio_brand_records(kind,data) values ('movement',$1)", [{ title:'Aviso de prueba',date:'2026-12-08',type:'Notificación',source:'Prueba' }]);
    assert.equal((await rows(alertCount))[0].total, 1);
    await rows("update cvstudio_brand_records set data = data || '{\"notes\":\"nuevo\"}' where kind='movement'");
    assert.equal((await rows(alertCount))[0].total, 1);
    await rows("select cvstudio_brand_event('Ingreso al módulo')");
    await assert.rejects(rows('delete from cvstudio_brand_log'), { code:'42501' });
    assert.ok((await rows('select * from cvstudio_brand_log')).length >= 4);
    await rows("insert into storage.objects values ('cvstudio-marca-privada',$1)", [doc + '/original']);
    await rows("insert into cvstudio_brand_records(id,kind,data,file) values ($1,'document',$2,$3)", [doc,{ title:'Documento' },{ name:'prueba.txt',mime:'text/plain',size:1,sha256:'a'.repeat(64) }]);
    assert.equal((await rows(queryVault)).length, 1);
    assert.equal((await rows("update storage.objects set name='different' where bucket_id='cvstudio-marca-privada' returning name")).length, 0);
    assert.equal((await rows("delete from storage.objects where bucket_id='cvstudio-marca-privada' returning name")).length, 0);
    await claims('authenticated', collaborator, collaboratorSession);
    assert.equal((await rows('select * from cvstudio_brand_records')).length, 0);
    assert.equal((await rows(queryVault)).length, 0);
    await assert.rejects(rows("select cvstudio_brand_event('Ingreso al módulo')"), { code:'42501' });
    await assert.rejects(rows("select cvstudio_brand_inpi_review(source_name=>'Expediente INPI')"), { code:'42501' });
    await claims('anon', null, null);
    assert.equal((await rows(queryVault)).length, 0);
    await assert.rejects(rows('select * from cvstudio_brand_inpi_reviews'), { code:'42501' });
    await claims('authenticated', owner, ownerSession);
    await rows("insert into cvstudio_brand_records(kind,data) values ('brand',$1)",[{title:'Prueba aislada',fee:'100'}]);
    const start = async () => (await rows("select cvstudio_brand_inpi_review(source_name=>'Expediente INPI') as result"))[0].result;
    const finish = async (id,outcome,data,error=null) => (await rows(
      "select cvstudio_brand_inpi_review($1,null,$2,$3,$4) as result",[id,outcome,data,error]))[0].result;
    const review = await start();
    assert.equal(review.outcome,'pending');
    await assert.rejects(finish(review.id,'observed',{owner_name:'dato excluido'}),{code:'22023'});
    await assert.rejects(finish(review.id,'observed',{observations:'OTRO'}),{code:'22023'});
    await assert.rejects(finish(review.id,'observed',{title:'Otra marca'}),{code:'22023'});
    await assert.rejects(finish(review.id,'observed',{published:'2026-02-31'}),{code:'22008'});
    assert.equal((await finish(review.id,'observed',{status:'Estado de prueba',published:'2026-12-09'})).outcome,'changed');
    assert.equal((await finish(review.id,'observed',{status:'Reenvío'})).outcome,'changed');
    assert.equal((await finish((await start()).id,'observed',{status:'Estado de prueba'})).outcome,'unchanged');
    await rows("update cvstudio_brand_records set data=data || '{\"status\":\"Edición manual\"}' where kind='brand'");
    assert.equal((await finish((await start()).id,'observed',{status:'Estado de prueba'})).outcome,'unchanged');
    assert.equal((await finish((await start()).id,'unavailable',{})).outcome,'unavailable');
    assert.equal((await finish((await start()).id,'error',{},'Portal inaccesible')).outcome,'error');
    assert.equal((await rows(alertCount))[0].total,2);
    assert.deepEqual((await rows("select data from cvstudio_brand_records where kind='brand'"))[0].data,
      {title:'Prueba aislada',fee:'100',status:'Estado de prueba',source:'Expediente INPI',published:'2026-12-09'});
    if (process.env.CVSTUDIO_INPI_CAPTURE) {
      const { parseInpiExcerpt } = require('../centro-operaciones-prueba/brand-security-model.js');
      const act = process.env.CVSTUDIO_INPI_ACT;
      const capture = fs.readFileSync(process.env.CVSTUDIO_INPI_CAPTURE,'utf8');
      const { fields } = parseInpiExcerpt(capture,act);
      await rows("update cvstudio_brand_records set data=data || $1 where kind='brand'",
        [{title:fields.title, act, class:fields.class}]);
      const officialReview = await start();
      const alertsBefore = (await rows(alertCount))[0].total;
      assert.equal((await finish(officialReview.id,'observed',fields)).outcome,'changed');
      assert.equal((await rows(alertCount))[0].total,alertsBefore + 1);
      assert.equal((await finish((await start()).id,'observed',fields)).outcome,'unchanged');
      assert.equal((await rows(alertCount))[0].total,alertsBefore + 1);
      assert.deepEqual((await rows('select observed from cvstudio_brand_inpi_reviews where id=$1',[officialReview.id]))[0].observed,fields);
      const saved = (await rows("select data from cvstudio_brand_records where kind='brand'"))[0].data;
      assert.equal(saved.location,fields.location);
      assert.equal(saved.filed,fields.filed);
      assert.equal(saved.published,'2026-12-09');
      assert.equal(saved.status,'Estado de prueba');
    }
    await assert.rejects(rows("update cvstudio_brand_inpi_reviews set outcome='error'"),{code:'42501'});
    await db.exec('reset role');
    await rows('delete from auth.sessions where id=$1', [ownerSession]);
    await claims('authenticated', owner, ownerSession);
    assert.equal((await rows('select cvstudio_brand_access() as allowed'))[0].allowed, false);
    console.log('PostgreSQL local: permisos, revocación, deduplicación, auditoría y bóveda verificados.');
  } finally { await db.close(); }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
