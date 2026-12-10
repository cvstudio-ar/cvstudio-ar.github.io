'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');

test('the vault encrypts at the edge, verifies identity and emits only requested secrets',async()=>{
  const fixtureKey=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  const configuration=JSON.stringify({current:'v1',keys:{v1:fixtureKey}});
  const identity='7a68df66-374b-470b-8776-4c82e2724df4', active='a013713a-0c0e-42cf-afa4-b8584d66e9b2';
  const separate='a013713a-0c0e-42cf-afa4-b8584d66e9b3', target='0c15ab93-bd9b-47b5-9c64-0c8b5fe7682e';
  const ownPassword='Prueba-local-direccion', clientPassword=' acceso Temporal ß 123 ';
  const jwt=id=>'e30.'+Buffer.from(JSON.stringify({session_id:id})).toString('base64url')+'.signature';
  let handler, row, attempted=0, audit, writes=0;
  const oldFetch=globalThis.fetch;
  globalThis.Deno={env:{get:name=>({
    SUPABASE_URL:'https://test.example',SUPABASE_ANON_KEY:'fixture-public',SUPABASE_SERVICE_ROLE_KEY:'fixture-backend',
    CVSTUDIO_CLIENT_VAULT_KEYS:configuration
  })[name]},serve:callback=>{handler=callback;}};
  const respond=(data,status=200)=>new Response(JSON.stringify(data),{status});
  globalThis.fetch=async(url,options)=>{
    const body=JSON.parse(options.body);
    const headers=options.headers;
    if(url.endsWith('credential_context'))return respond(headers.Authorization==='Bearer '+jwt(active)
      ?{actor:identity,session:active,email:'fixture@example.org'}:null);
    if(url.endsWith('grant_type=password')){
      attempted++;
      assert.equal(body.email,'fixture@example.org');
      return body.password===ownPassword?respond({access_token:jwt(separate),user:{id:identity}}):respond({},400);
    }
    if(url.endsWith('/logout?scope=local')){
      assert.equal(headers.Authorization,'Bearer '+jwt(separate));
      return new Response(null,{status:204});
    }
    assert.equal(headers.Authorization,'Bearer fixture-backend');
    assert.ok(!options.body.includes(ownPassword)&&!options.body.includes(clientPassword)&&!options.body.includes(fixtureKey));
    assert.equal(body.actor_id,identity);
    assert.equal(body.session_id,active);
    if(body.action==='list')return respond(row?[{id:row.id,fields:row.fields,revision:row.revision}]:[]);
    if(body.action==='save'){
      writes++;
      row={id:body.item,fields:body.fields,envelope:body.envelope,revision:1};
      return respond(true);
    }
    if(body.action==='rate')return respond(true);
    if(body.action==='seal-read')return respond({...row.envelope,revision:row.revision});
    if(body.action==='audit-copy'||body.action==='audit-reveal'){audit=body.action;return respond(true);}
    if(body.action==='delete'){row=null;return respond(true);}
    throw Error('Unexpected fixture action');
  };
  try{
    await import('../supabase/functions/client-vault/index.ts');
    const send=(action,fields={},token=jwt(active),origin='https://cvstudio.com.ar')=>handler(new Request('https://test.example/fn',{
      method:'POST',headers:{authorization:'Bearer '+token,origin},body:JSON.stringify({action,target,...fields})
    }));
    assert.equal((await send('status')).status,200);
    assert.equal((await send('list',{},jwt(separate))).status,403);
    assert.equal((await send('list',{},jwt(active),'https://unrelated.example')).status,403);
    assert.equal((await send('save',{fields:{name:'Panel',category:'Cloudflare',holder:'Cliente',url:'https://example.org/?token=x'},password:clientPassword})).status,400);
    assert.equal(writes,0);
    assert.equal((await send('save',{fields:{name:'Panel',category:'Hosting',holder:'Cliente',url:'https://example.org/login',
      email:'support@example.org',notes:'Acceso autorizado para pruebas'},password:clientPassword})).status,200);
    assert.ok(row.envelope.data&&!row.envelope.data.includes(clientPassword));
    const list=await send('list');
    assert.equal(list.headers.get('Cache-Control'),'no-store');
    const text=await list.text();
    assert.ok(!text.includes(row.envelope.data)&&!text.includes(clientPassword));
    assert.equal((await send('reveal',{item:row.id})).status,400);
    assert.equal((await send('reveal',{item:row.id,verification:'incorrecta'})).status,401);
    assert.equal((await (await send('copy',{item:row.id,verification:ownPassword})).json()).password,clientPassword);
    assert.equal(attempted,2);
    assert.equal(audit,'audit-copy');
    assert.equal((await (await send('reveal',{item:row.id,verification:ownPassword})).json()).password,clientPassword);
    assert.equal(audit,'audit-reveal');
    const {vaultCrypto}=await import('../supabase/functions/client-vault/crypto.mjs');
    const crypt=vaultCrypto(configuration);
    await assert.rejects(crypt.decrypt(identity,row.id,row.envelope));
    const corrupted={...row.envelope,data:(row.envelope.data[0]==='A'?'B':'A')+row.envelope.data.slice(1)};
    await assert.rejects(crypt.decrypt(target,row.id,corrupted));
    assert.equal((await send('delete',{item:row.id,expected:1})).status,200);
    assert.deepEqual(await (await send('list')).json(),[]);
  }finally{globalThis.fetch=oldFetch;delete globalThis.Deno;}
});

test('database permissions, encrypted payload persistence and project isolation',async()=>{
  const {PGlite}=require(process.env.CVSTUDIO_PGLITE_MODULE||'@electric-sql/pglite');
  const db=new PGlite();
  const actor='bfd46ba6-990a-4a9c-ba43-2a618ad30f37', session='bfd46ba6-990a-4a9c-ba43-2a618ad30f38';
  const first='bfd46ba6-990a-4a9c-ba43-2a618ad30f39',second='bfd46ba6-990a-4a9c-ba43-2a618ad30f40',item='bfd46ba6-990a-4a9c-ba43-2a618ad30f41';
  const sql=(query,params)=>db.query(query,params).then(r=>r.rows);
  try{
    await db.exec(`
      create role anon;create role authenticated;create role service_role;
      create schema auth;create schema cvstudio_brand_private;
      grant usage on schema cvstudio_brand_private to authenticated,service_role;
      create table auth.users(id uuid primary key,email text);
      create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
      create table cvstudio_brand_private.administrators(user_id uuid);
      create table public.cvstudio_web_targets(id uuid primary key,site_url text,archived_at timestamptz);
      create table public.cvstudio_brand_log(actor uuid,action text,record_id uuid,kind text);
      create function auth.uid() returns uuid language sql as
        'select NULLIF(current_setting(''fixture.actor'',true),'''')::uuid';
      create function auth.jwt() returns jsonb language sql as
        'select jsonb_build_object(''session_id'',current_setting(''fixture.session'',true))';
      create function cvstudio_brand_private.is_owner() returns boolean language sql as 'select auth.uid() is not null';
    `);
    await sql("insert into auth.users values($1,'fixture@example.org')",[actor]);
    await sql('insert into auth.sessions values($1,$2,null)',[session,actor]);
    await sql('insert into cvstudio_brand_private.administrators values($1)',[actor]);
    await sql("insert into public.cvstudio_web_targets values($1,'https://first.example.org/',null),($2,'https://second.example.org/',null)",[first,second]);
    await db.exec(fs.readFileSync(path.join(__dirname,'../docs/supabase/CLIENTES_BOVEDA_ACCESOS.sql'),'utf8'));
    const migrations=path.join(__dirname,'../supabase/migrations');
    for(const migration of fs.readdirSync(migrations).filter(name=>/_cvstudio_client_vault_/.test(name)).sort()){
      await db.exec(fs.readFileSync(path.join(migrations,migration),'utf8'));
    }
    let activeSession=session;
    const operation=(target,record,action,fields=null,envelope=null,revision=null)=>sql(
      'select public.cvstudio_client_credential_operation($1,$2,$3,$4,$5,$6,$7,$8) result',
      [actor,activeSession,target,record,action,fields,envelope,revision]).then(r=>r[0].result);
    await db.exec('set role authenticated');
    await assert.rejects(operation(first,null,'list'),{code:'42501'});
    assert.equal((await sql('select public.cvstudio_client_credential_context() result'))[0].result,null);
    await sql("select set_config('fixture.actor',$1,false),set_config('fixture.session',$2,false)",[actor,session]);
    assert.equal((await sql('select public.cvstudio_client_credential_context() result'))[0].result.actor,actor);
    await assert.rejects(sql('select * from cvstudio_brand_private.client_credentials'),{code:'42501'});
    await db.exec('set role service_role');
    const fields={name:'Panel de alojamiento',category:'Hosting',holder:'Cliente',notes:'Acceso autorizado para pruebas'};
    const envelope={kid:'v1',iv:'AAAAAAAAAAAAAAAA',data:'QUJDRA=='};
    await operation(first,item,'save',fields,envelope);
    assert.deepEqual(await operation(second,null,'list'),[]);
    await assert.rejects(operation(second,item,'seal-read'),{code:'P0002'});
    const listed=(await operation(first,null,'list'))[0];
    assert.deepEqual(listed.fields,fields);
    assert.equal(listed.sealed,undefined);
    await db.exec('reset role');
    await sql('delete from auth.sessions where id=$1',[activeSession]);
    await db.exec('set role service_role');
    await assert.rejects(operation(first,null,'list'),{code:'42501'});
    await db.exec('reset role');
    activeSession=crypto.randomUUID();
    await sql('insert into auth.sessions values($1,$2,null)',[activeSession,actor]);
    await db.exec('set role service_role');
    assert.deepEqual(await operation(first,null,'list'),[listed]);
    await operation(first,item,'save',{...fields,name:'Repositorio'},null,1);
    await assert.rejects(operation(first,item,'delete',null,null,1),{code:'40001'});
    assert.equal((await operation(first,item,'seal-read')).data,envelope.data);
    await operation(first,item,'audit-reveal',null,null,2);
    for(let i=0;i<10;i++)assert.equal(await operation(first,null,'rate'),true);
    assert.equal(await operation(first,null,'rate'),false);
    await operation(first,item,'delete',null,null,2);
    assert.deepEqual(await operation(first,null,'list'),[]);
    await db.exec('reset role');
    assert.equal((await sql('select count(*)::int n from public.cvstudio_brand_log'))[0].n,4);
    await sql('delete from auth.sessions where id=$1',[activeSession]);
    await db.exec('set role service_role');
    await assert.rejects(operation(first,null,'list'),{code:'42501'});
  }finally{await db.close();}
});
