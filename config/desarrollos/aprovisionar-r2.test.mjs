import assert from 'node:assert/strict';
import { test } from 'node:test';
import { provisionR2 } from './aprovisionar-r2.mjs';

const env={
  CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),
  CLOUDFLARE_R2_PROVISION_TOKEN:'synthetic-test-token',
};

function cloudflare({exists=false,isPublic=false,breakRead=false}={}){
  let data;
  const operations=[];
  const envelope=result=>Response.json({success:true,result});
  const missing=()=>new Response(null,{status:404});
  const request=async (url,options)=>{
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer synthetic-test-token');
    const path=new URL(url).pathname;
    const method=options.method??'GET';
    if(path.endsWith('/tokens/verify'))return envelope({status:'active'});
    if(path.endsWith('/r2/buckets')){
      if(method==='GET')return envelope({buckets:[]});
      operations.push('create');
      return envelope(JSON.parse(options.body));
    }
    if(path.endsWith('/domains/managed'))return envelope({enabled:isPublic});
    if(path.endsWith('/domains/custom'))return envelope({domains:[]});
    if(!path.includes('/objects/'))return exists?envelope({name:'cvstudio-demo-master-test'}):missing();
    operations.push(method);
    if(method==='PUT'){
      data=options.body;
      return envelope({});
    }
    if(method==='DELETE'){
      data=undefined;
      return new Response(null,{status:204});
    }
    return data?new Response(breakRead?'modified':data):missing();
  };
  return {request,operations};
}

test('creates a private bucket and verifies two writes, reads and deletion',async()=>{
  const cloud=cloudflare();
  const result=await provisionR2('master-test',env,cloud.request);
  assert.equal(result.bucket,'cvstudio-demo-master-test');
  assert.deepEqual(cloud.operations,['create','PUT','GET','PUT','GET','DELETE','GET']);
});

test('refuses existing or publicly accessible buckets before uploading',async()=>{
  const existing=cloudflare({exists:true});
  await assert.rejects(provisionR2('master-test',env,existing.request),/ya existe/);
  assert.deepEqual(existing.operations,[]);
  const open=cloudflare({isPublic:true});
  await assert.rejects(provisionR2('master-test',env,open.request),/acceso público/);
  assert.deepEqual(open.operations,['create']);
});

test('removes the synthetic object even when the readback fails',async()=>{
  const cloud=cloudflare({breakRead:true});
  await assert.rejects(provisionR2('master-test',env,cloud.request),/No coincidió/);
  assert.deepEqual(cloud.operations,['create','PUT','GET','DELETE','GET']);
});
