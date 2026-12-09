'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const engine = import('../supabase/functions/web-monitor/probe.mjs');

test('only globally routable IPv4 addresses are eligible for a pinned connection', async () => {
  const {publicIPv4} = await engine;
  for (const address of ['127.0.0.1','10.0.0.1','169.254.169.254','172.16.0.1','192.168.1.1','100.64.0.1',
    '192.0.2.1','198.18.0.1','203.0.113.1','224.0.0.1','::1','::ffff:127.0.0.1','999.0.0.1']) {
    assert.equal(publicIPv4(address),false,address);
  }
  assert.equal(publicIPv4('104.21.32.1'),true);
});

test('a hostname outside the approved registry cannot start an outbound check', async () => {
  const {run} = await engine;
  for (const hostname of ['internal.invalid','127.0.0.1','cvstudio.com.ar.other.invalid','https://cvstudio.com.ar']) {
    await assert.rejects(run({hostname,security:true}),/Target not approved/);
  }
});

const root='cvstudio.com.ar';
const canonical='https://'+root+'/';
const secureWww='https://www.'+root+'/';
const insecureWww='http://www.'+root+'/';
const valid={valid:true};

test('accepts the observed Cloudflare HTTPS upgrade and subsequent canonical redirect', async () => {
  const {traceRedirects}=await engine;
  const responses={
    ['http://'+root+'/']:{http:301,location:canonical},
    [insecureWww]:{http:301,location:secureWww},
    [secureWww]:{http:301,location:canonical,tls:valid},
    [canonical]:{http:200,tls:valid}
  };
  for(const start of Object.keys(responses)){
    const chain=await traceRedirects(start,root,url=>responses[url.href]);
    assert.equal(chain.state,'ok',start);
    assert.equal(chain.finalUrl,canonical);
  }
  const www=await traceRedirects(insecureWww,root,url=>responses[url.href]);
  assert.deepEqual(www.hops.map(({http,location})=>[http,location]),[[301,secureWww],[301,canonical],[200,undefined]]);
});

test('keeps true redirects failures open and does not resolve an incomplete probe', async () => {
  const {traceRedirects}=await engine;
  const cases=[
    [insecureWww,{http:200},'warning',undefined],
    [insecureWww,{http:301},'warning','redirect_no_location'],
    [insecureWww,{http:301,location:'https://example.org/'},'warning','redirect_blocked'],
    [secureWww,{http:301,location:insecureWww,tls:valid},'warning','redirect_insecure'],
    [secureWww,{http:301,location:secureWww,tls:valid},'warning','redirect_loop'],
    [secureWww,{http:200,tls:{valid:false}},'warning','tls'],
    [secureWww,{http:200,tls:valid},'warning',undefined],
    [canonical,{http:503,tls:valid},'warning',undefined],
    [canonical,{error:'timeout'},'pending','timeout']
  ];
  for(const [start,response,state,error] of cases){
    let requests=0;
    const chain=await traceRedirects(start,root,()=>{requests++;return response;});
    assert.equal(chain.state,state);
    assert.equal(chain.error,error);
    assert.equal(requests,1);
  }
});

test('distinguishes report-only, active, mixed, missing and unverified coverage', async () => {
  const {classifyBrowserPolicies,summarizeBrowserPolicies}=await engine;
  const report=classifyBrowserPolicies({'content-security-policy-report-only':"default-src 'self'",
    'permissions-policy':'camera=(self), microphone=(self), geolocation=(self), usb=()'});
  assert.deepEqual(report,{csp:'reporting',permissions:['camera','microphone','geolocation','usb']});
  const active=classifyBrowserPolicies({'content-security-policy':"default-src 'self'",'permissions-policy':'camera=(self)'});
  const both=classifyBrowserPolicies({'content-security-policy':"script-src 'self'",'content-security-policy-report-only':"object-src 'none'"});
  const absent=classifyBrowserPolicies({'content-security-policy':'unsupported text','permissions-policy':'camera=broken'});
  const page=(name,policies)=>({name,probe:{http:200,tls:{valid:true},policies}});
  assert.equal(summarizeBrowserPolicies([page('Portada',report),page('Centro',report)]).csp,'monitoring');
  assert.equal(summarizeBrowserPolicies([page('Portada',active),page('Centro',report)]).csp,'monitoring');
  assert.equal(summarizeBrowserPolicies([page('Portada',active),page('Centro',both)]).csp,'ok');
  assert.equal(summarizeBrowserPolicies([page('Portada',active),page('Centro',absent)]).csp,'warning');
  assert.equal(summarizeBrowserPolicies([page('Portada',active),page('Centro',absent)]).permissions,'warning');
  assert.equal(summarizeBrowserPolicies([page('Portada',active),{name:'Centro',probe:{http:503}}]).csp,'pending');
});
test('client probes keep approved redirects and reject all other destinations', async () => {
  const {clientChain,clientUrl,clientOutcome}=await engine;
  const primary='https://project.example.org/';
  const alias='https://www.project.example.org/site';
  const allowed=new Set(['project.example.org','www.project.example.org']);
  const redirect=location=>({http:302,location,tls:{valid:true}});
  assert.equal((await clientChain(primary,allowed,async u=>u.href===primary?redirect(alias):{http:200,tls:{valid:true}})).finalUrl,alias);
  for(const location of ['http://project.example.org/','https://neighbor.example.org/','http://169.254.169.254/',
    'https://project.example.org/private?secret=x','https://www.project.example.org:8443/']){
    let visits=0;
    const result=await clientChain(primary,allowed,async()=>{visits++;return redirect(location);});
    assert.equal(visits,1,location);
    assert.equal(result.error,'redirect_blocked',location);
  }
  for(const invalid of ['https://127.0.0.1/','https://localhost/','https://project.example.org/test%0a','https://u:p@project.example.org/'])
    assert.throws(()=>clientUrl(invalid));
  assert.equal(clientOutcome({http:503}),'failed');
  assert.equal(clientOutcome({http:403}),'warning');
  assert.equal(clientOutcome({http:429}),'warning');
  assert.equal(clientOutcome({error:'resolver'}),'warning');
  assert.equal(clientOutcome({http:200,tls:{valid:false}}),'warning');
  assert.equal(clientOutcome({http:200,tls:{valid:true}}),'online');
});
