import {connect as connectTCP,isIP} from 'node:net';
import {connect as connectTLS} from 'node:tls';
import {Buffer} from 'node:buffer';
import {X509Certificate} from 'node:crypto';

const approved = new Set(['cvstudio.com.ar']);
const failure = value => ({error:value});
export function publicIPv4(address) {
  if (isIP(address) !== 4) return false;
  const [a,b,c] = address.split('.').map(Number);
  return !(a===0 || a===10 || a===127 || a>=224 || a===100&&b>=64&&b<=127 ||
    a===169&&b===254 || a===172&&b>=16&&b<=31 || a===192&&(b===168||b===0&&(c===0||c===2)||b===88&&c===99) ||
    a===198&&(b===18||b===19||b===51&&c===100) || a===203&&b===0&&c===113);
}
export function clientUrl(input) {
  const url=new URL(input);
  if(!['http:','https:'].includes(url.protocol)||url.port||url.username||url.password||url.search||url.hash||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(url.hostname)||
    /(?:^|\.)(?:localhost|local|internal|lan|test|example|invalid|onion)$/.test(url.hostname)||
    url.pathname.length>600||/%(?:0[0-9a-f]|1[0-9a-f]|7f|2f|5c)/i.test(url.pathname)) throw new Error('URL pública no permitida');
  return url;
}

export async function clientChain(start,hosts,probe) {
  let url=clientUrl(start);
  const visited=new Set(), hops=[];
  const started=performance.now();
  let last;
  for(let hop=0;hop<5;hop++){
    visited.add(url.href);
    last=await probe(url);
    const entry={url:url.href,http:last.http??null};
    hops.push(entry);
    if(last.error)break;
    if(![301,302,303,307,308].includes(last.http))break;
    if(!last.location){last={...last,error:'redirect_no_location'};break;}
    let next;
    try{next=clientUrl(new URL(last.location,url).href);}catch{last={...last,error:'redirect_blocked'};break;}
    if(!hosts.has(next.hostname)||(url.protocol==='https:'&&next.protocol!=='https:')){
      last={...last,error:'redirect_blocked'};break;
    }
    entry.location=next.href;
    if(visited.has(next.href)||hop===4){last={...last,error:'redirect_loop'};break;}
    url=next;
  }
  const {location,headers,policies,...safe}=last;
  return {...safe,hops,finalUrl:last.http?url.href:null,ms:Math.round(performance.now()-started)};
}

export function clientOutcome(probe) {
  if(!probe.error&&probe.http>=200&&probe.http<300&&probe.tls?.valid!==false)return 'online';
  if(['network','timeout'].includes(probe.error)||(!probe.error&&probe.http>=500&&probe.http<600))return 'failed';
  return 'warning';
}

async function runClient(target) {
  const initial=clientUrl(target.clientUrl);
  const alias=initial.hostname.startsWith('www.')?initial.hostname.slice(4):'www.'+initial.hostname;
  const hosts=new Set([initial.hostname,...(target.checkWww?[alias]:[])]);
  async function scan(start,attempt) {
    const addresses=new Map();
    const chain=await clientChain(start,hosts,async url=>{
      const answer=await dns(url.hostname,'A');
      if(answer.records.some(ip=>!publicIPv4(ip)))return failure('address_blocked');
      if(!answer.records.length)return failure(answer.status===-1?'resolver':'dns');
      const ip=answer.records[attempt%answer.records.length];
      addresses.set(url.hostname,ip);
      const head=await request(url,ip);
      return [403,405,501].includes(head.http)?request(url,ip,'GET'):head;
    });
    if(target.security&&chain.tls?.valid&&!chain.tls.expires&&chain.finalUrl){
      const host=new URL(chain.finalUrl).hostname;
      const ip=addresses.get(host);
      if(ip)chain.tls.expires=await tls12Expiry(host,ip);
    }
    return chain;
  }
  let attempts=1;
  let probe=await scan(initial.href,0);
  const firstFailureAt=new Date().toISOString();
  let state=clientOutcome(probe);
  if(state==='failed'){
    await new Promise(done=>setTimeout(done,1500));
    probe=await scan(initial.href,1);
    state=clientOutcome(probe);
    attempts=2;
  }
  const alternate=new URL(initial);
  alternate.hostname=alias;
  const www=target.checkWww?await scan(alternate.href,0):null;
  return {web:{apex:probe,www,state:state==='failed'?'down':state==='online'&&www&&clientOutcome(www)!=='online'?'warning':state,
    attempts,...(state==='failed'?{detectedAt:firstFailureAt}:{})},
    ...(target.security?{security:{tls:probe.tls||null,tlsWww:www?.tls||null}}:{})};
}
async function dns(name,type,checkingDisabled=false) {
  try {
    const url = new URL('https://dns.google/resolve');
    url.search = new URLSearchParams({name,type,do:'1',cd:checkingDisabled?'1':'0'}).toString();
    const response = await fetch(url,{signal:AbortSignal.timeout(5000),redirect:'error'});
    if (!response.ok) return {status:-1,ad:false,records:[]};
    const payload = await response.json();
    const types = {A:1,AAAA:28,NS:2,MX:15,TXT:16,DS:43};
    return {status:payload.Status,ad:payload.AD===true,
      records:(payload.Answer || []).filter(record=>record.type===types[type]).map(record=>String(record.data).slice(0,500)).slice(0,12)};
  } catch { return {status:-1,ad:false,records:[]}; }
}
function request(url,address,method='HEAD') {
  return new Promise(resolve=>{
    const started=performance.now();
    const secure=url.protocol==='https:';
    const connected=()=>socket.write(method+' '+url.pathname+' HTTP/1.1\r\nHost: '+url.hostname+
      '\r\nUser-Agent: CVStudio-Web-Monitor/1.0\r\nAccept: text/html\r\nConnection: close\r\n\r\n');
    const socket=secure?connectTLS({host:address,port:443,servername:url.hostname,rejectUnauthorized:true},connected)
      :connectTCP({host:address,port:80},connected);
    let raw='';
    const done=result=>{resolve(result);socket.destroy();};
    socket.on('data',chunk=>{
      raw+=chunk.toString('latin1');
      const end=raw.indexOf('\r\n\r\n');
      if(end<0){if(raw.length>24000)done(failure('response_limit'));return;}
      if(end>24000){done(failure('response_limit'));return;}
      const [line,...fields]=raw.slice(0,end).split('\r\n');
      const code=Number(line.match(/^HTTP\/1\.[01]\s+(\d{3})\b/)?.[1]);
      if(!code){done(failure('protocol'));return;}
      const received=Object.create(null);
      const repeatable=new Set(['content-security-policy','content-security-policy-report-only','permissions-policy']);
      for (const field of fields) {
        const i=field.indexOf(':');
        if(i<=0)continue;
        const name=field.slice(0,i).toLowerCase();
        const value=field.slice(i+1).trim();
        received[name]=received[name]&&repeatable.has(name)?received[name]+', '+value:value;
      }
      let expires=null;
      if(secure){
        try {
          const expiry=Date.parse(socket.getPeerCertificate()?.valid_to || '');
          if(Number.isFinite(expiry))expires=new Date(expiry).toISOString();
        } catch { /* This runtime may not expose certificate metadata. */ }
      }
      const headers=['strict-transport-security','content-security-policy','content-security-policy-report-only','x-content-type-options','x-frame-options','referrer-policy','permissions-policy'];
      const observed=Object.fromEntries(headers.map(name=>[name,Boolean(received[name])]));
      const policies=classifyBrowserPolicies(received);
      observed['content-security-policy']=policies.csp==='active'||policies.csp==='both';
      observed['content-security-policy-report-only']=policies.csp==='reporting'||policies.csp==='both';
      observed['permissions-policy']=policies.permissions.length>0;
      observed['strict-transport-security']=/\bmax-age\s*=\s*[1-9]\d*/i.test(received['strict-transport-security']||'');
      observed['x-content-type-options']=/^nosniff$/i.test(received['x-content-type-options']||'');
      observed['x-frame-options']=/^(DENY|SAMEORIGIN)$/i.test(received['x-frame-options']||'') ||
        /(?:^|;)\s*frame-ancestors\s+(?:'none'|'self')\s*(?:;|$)/i.test(received['content-security-policy']||'');
      done({http:code,ms:Math.round(performance.now()-started),location:received.location,
        headers:observed,policies,tls:secure?{valid:socket.authorized===true,expires}:null});
    });
    const timer=setTimeout(()=>done(failure('timeout')),6500);
    socket.on('close',()=>{clearTimeout(timer);resolve(failure('network'));});
    socket.on('error',error=>{
      const code=String(error.code || '');
      done(failure(/CERT|SSL|TLS|SELF_SIGNED/i.test(code+' '+error.message)?'tls':'network'));
    });
  });
}
export function classifyBrowserPolicies(headers) {
  const hasDirective=value=>/(?:^|[;,])\s*(?:(?:default|script|style|object|frame|connect|img|font|media|worker)-src|(?:script|style)-src-(?:elem|attr)|base-uri|form-action|frame-ancestors)\s+[^;,\s]+/i.test(value||'');
  const active=hasDirective(headers['content-security-policy']);
  const report=hasDirective(headers['content-security-policy-report-only']);
  const features=new Set(['camera','microphone','geolocation','usb','browsing-topics','payment','autoplay','fullscreen','display-capture']);
  const permissions=String(headers['permissions-policy']||'').split(',')
    .map(item=>item.trim().match(/^([a-z-]+)\s*=\s*(?:\*|\(\s*(?:(?:self|"https:\/\/[^"\s]+")\s*)*\))$/i)?.[1]?.toLowerCase())
    .filter(name=>features.has(name));
  return {csp:active?report?'both':'active':report?'reporting':'absent',permissions:[...new Set(permissions)]};
}

export function summarizeBrowserPolicies(pages) {
  const checked=pages.map(({name,probe})=>({name,policy:probe?.http>=200&&probe.http<300&&probe.tls?.valid===true?probe.policies:null}));
  const all=checked.length>0&&checked.every(item=>item.policy);
  const csp=checked.some(item=>item.policy?.csp==='absent')?'warning':!all?'pending':
    checked.every(item=>['active','both'].includes(item.policy.csp))?'ok':'monitoring';
  const permissions=checked.some(item=>item.policy&&!item.policy.permissions.length)?'warning':all?'ok':'pending';
  const modes={active:'aplicada',both:'aplicada y con política de evaluación',reporting:'solo reporte',absent:'no observada'};
  return {csp,permissions,checked,
    cspEvidence:checked.map(({name,policy})=>name+': '+(policy?modes[policy.csp]:'no verificada')).join(' · '),
    permissionEvidence:checked.map(({name,policy})=>name+': '+(policy?policy.permissions.join(', ')||'sin directivas reconocidas':'no verificada')).join(' · ')};
}

function allowedUrl(url,root,path='/') {
  return (url.hostname===root||url.hostname==='www.'+root) && ['http:','https:'].includes(url.protocol) &&
    !url.port&&!url.username&&!url.password&&url.pathname===path&&!url.search&&!url.hash;
}

export async function traceRedirects(start,root,probe) {
  let url=new URL(start);
  const hops=[];
  const visited=new Set();
  const began=performance.now();
  let firstResponse;
  function result(response,state,error) {
    const {location,...safe}=response;
    return {...safe,state,...(error?{error}:{}),hops,firstHttp:firstResponse?.http,firstTls:firstResponse?.tls,
      finalHost:response.http?url.hostname:null,finalUrl:response.http?url.href:null,ms:Math.round(performance.now()-began)};
  }
  if(!allowedUrl(url,root))return result({},'warning','redirect_blocked');
  for(let hop=0;hop<4;hop++){
    visited.add(url.href);
    const response=await probe(url);
    firstResponse ||= response;
    const entry={url:url.href,http:response.http ?? null};
    hops.push(entry);
    if(response.error)return result(response,response.error==='tls'?'warning':'pending');
    if(url.protocol==='https:'&&response.tls?.valid!==true)return result(response,'warning','tls');
    if(![301,302,303,307,308].includes(response.http)){
      return result(response,response.http>=200&&response.http<300&&url.href==='https://'+root+'/'?'ok':'warning');
    }
    if(!response.location)return result(response,'warning','redirect_no_location');
    let next;
    try {next=new URL(response.location,url);} catch {return result(response,'warning','redirect_blocked');}
    if(!allowedUrl(next,root)||next.protocol!=='https:'){
      entry.location=allowedUrl(next,root)?next.href:'Destino fuera del alcance autorizado';
      return result(response,'warning',next.protocol==='http:'&&allowedUrl(next,root)?'redirect_insecure':'redirect_blocked');
    }
    entry.location=next.href;
    if(visited.has(next.href)||hop===3)return result(response,'warning','redirect_loop');
    url=next;
  }
}
function derExpiry(certificate) {
  function element(offset,limit) {
    if(offset+2>limit)throw new Error('Invalid DER');
    const tag=certificate[offset++];
    let length=certificate[offset++];
    if(length&128){
      const size=length&127;
      if(!size||size>3||offset+size>limit)throw new Error('Invalid DER length');
      length=certificate.readUIntBE(offset,size);
      offset+=size;
    }
    if(offset+length>limit)throw new Error('Truncated DER');
    return {tag,start:offset,end:offset+length};
  }
  const outer=element(0,certificate.length);
  const body=element(outer.start,outer.end);
  if(outer.tag!==48||body.tag!==48)return null;
  let field=element(body.start,body.end);
  if(field.tag===160)field=element(field.end,body.end);
  if(field.tag!==2)return null;
  const signature=element(field.end,body.end);
  const issuer=element(signature.end,body.end);
  const validity=element(issuer.end,body.end);
  if(validity.tag!==48)return null;
  const notBefore=element(validity.start,validity.end);
  const notAfter=element(notBefore.end,validity.end);
  const value=certificate.toString('ascii',notAfter.start,notAfter.end);
  const match=value.match(notAfter.tag===23?/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/:
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/);
  if(!match||![23,24].includes(notAfter.tag))return null;
  const year=match[1].length===4?Number(match[1]):Number(match[1])+(Number(match[1])>=50?1900:2000);
  const expiry=Date.parse(year+'-'+match[2]+'-'+match[3]+'T'+match[4]+':'+match[5]+':'+match[6]+'Z');
  return Number.isFinite(expiry)?new Date(expiry).toISOString():null;
}
// Some edge runtimes validate TLS but omit the peer certificate from their socket API.
// Read the leaf offered by a normal TLS 1.2 hello to the same approved IP and SNI.
function tls12Expiry(host,address) {
  const bytes=(...values)=>Buffer.from(values);
  const length16=n=>bytes(n>>8,n&255);
  const length24=n=>bytes(n>>16,n>>8&255,n&255);
  const join=(...parts)=>Buffer.concat(parts);
  const list=value=>join(length16(value.length),value);
  const extension=(type,value)=>join(length16(type),list(value));
  const name=Buffer.from(host,'ascii');
  const extensions=join(extension(0,list(join(bytes(0),list(name)))),
    extension(10,list(bytes(0,29,0,23,0,24))),extension(11,bytes(1,0)),
    extension(13,list(bytes(4,3,5,3,6,3,8,4,8,5,8,6,4,1,5,1,6,1))));
  const hello=join(bytes(3,3),Buffer.from(crypto.getRandomValues(new Uint8Array(32))),bytes(0),
    list(bytes(0xc0,0x2b,0xc0,0x2f,0xc0,0x2c,0xc0,0x30,0xcc,0xa8,0xcc,0xa9)),bytes(1,0),list(extensions));
  const handshake=join(bytes(1),length24(hello.length),hello);
  const packet=join(bytes(22,3,1),list(handshake));
  return new Promise(resolve=>{
    const socket=connectTCP({host:address,port:443},()=>socket.write(packet));
    let incoming=Buffer.alloc(0), messages=Buffer.alloc(0), received=0;
    const stop=value=>{resolve(value);socket.destroy();};
    const timeout=setTimeout(()=>stop(null),5000);
    socket.on('error',()=>stop(null));
    socket.on('close',()=>{clearTimeout(timeout);resolve(null);});
    socket.on('data',chunk=>{
      received+=chunk.length;
      if(received>70000){stop(null);return;}
      incoming=join(incoming,chunk);
      while(incoming.length>=5){
        const size=incoming.readUInt16BE(3);
        if(size>18432||incoming[0]===21){stop(null);return;}
        if(incoming.length<5+size)return;
        if(incoming[0]===22)messages=join(messages,incoming.subarray(5,5+size));
        incoming=incoming.subarray(5+size);
        while(messages.length>=4){
          const len=messages.readUIntBE(1,3);
          if(messages.length<len+4)break;
          if(messages[0]===11){
            try{
              const leafSize=messages.readUIntBE(7,3);
              if(leafSize<=0||leafSize>len-6){stop(null);return;}
              const certificate=messages.subarray(10,10+leafSize);
              // The companion TLS connection has already authenticated this SNI.
              // Older Node compatibility layers may not implement X509Certificate.
              try {
                const leaf=new X509Certificate(certificate);
                const expiry=Date.parse(leaf.validTo);
                stop(leaf.checkHost(host)&&Number.isFinite(expiry)?new Date(expiry).toISOString():null);
              } catch {stop(derExpiry(certificate));}
            }catch{stop(null);}
            return;
          }
          messages=messages.subarray(4+len);
        }
      }
    });
  });
}
export async function run(target) {
  if(target.clientUrl)return runClient(target);
  const root=target.hostname;
  if (!approved.has(root)) throw new Error('Target not approved');
  let cache=new Map();
  const resolve=(name,type)=>{
    const key=name+' '+type;
    if(!cache.has(key))cache.set(key,dns(name,type));
    return cache.get(key);
  };
  async function single(url,attempt=0,path='/') {
    if (!allowedUrl(url,root,path)) return failure('redirect_blocked');
    const resolved=await resolve(url.hostname,'A');
    if (resolved.records.some(address=>!publicIPv4(address))) return failure('address_blocked');
    if (!resolved.records.length) return failure(resolved.status===-1?'resolver':'dns');
    const address=resolved.records[attempt%resolved.records.length];
    const first=await request(url,address);
    return first.http===405||first.http===501?request(url,address,'GET'):first;
  }
  const trace=(scheme,host,attempt=0)=>traceRedirects(scheme+'://'+host+'/',root,url=>single(url,attempt));
  const working=result=>result.http>=200&&result.http<300&&!result.error;
  const negative=result=>!working(result)&&(!result.http || result.http>=500);
  let [apex,www] = await Promise.all([trace('https',root),trace('https','www.'+root)]);
  let state=working(apex)&&working(www)?'online':'warning', attempts=1;
  if (negative(apex)&&negative(www)) {
    const first=apex.error, firstWww=www.error;
    await new Promise(done=>setTimeout(done,1600));
    cache=new Map();
    [apex,www]=await Promise.all([trace('https',root,1),trace('https','www.'+root,1)]);
    attempts=2;
    const observable=result=>!['resolver','address_blocked','redirect_blocked','redirect_loop'].includes(result.error);
    state=negative(apex)&&negative(www)&&observable(apex)&&observable(www)&&
      !['resolver','address_blocked'].includes(first)&&!['resolver','address_blocked'].includes(firstWww)
      ? 'down':working(apex)&&working(www)?'online':'warning';
  }
  const web={state,attempts,apex,www};
  if (!target.security) return {web};
  const [plain,plainWww,center,a,aaaa,ns,mx,txt,dmarc,ds,wwwA,...dkim] = await Promise.all([
    trace('http',root),trace('http','www.'+root),
    single(new URL('https://'+root+'/centro-operaciones-prueba/'),0,'/centro-operaciones-prueba/'),
    ...['A','AAAA','NS','MX','TXT'].map(type=>resolve(root,type)),resolve('_dmarc.'+root,'TXT'),resolve(root,'DS'),resolve('www.'+root,'A'),
    ...(target.selectors||[]).slice(0,5).map(selector=>/^[A-Za-z0-9_-]{1,63}$/.test(selector)?resolve(selector+'._domainkey.'+root,'TXT'):Promise.resolve({status:-1,records:[]}))
  ]);
  const tls=apex.firstTls||apex.tls;
  const tlsWww=www.firstTls||www.tls;
  await Promise.all([[tls,root,a.records],[tlsWww,'www.'+root,wwwA.records]].map(async ([metadata,host,addresses])=>{
    if(metadata?.valid&&!metadata.expires&&addresses.length&&addresses.every(publicIPv4)){
      metadata.expires=await tls12Expiry(host,addresses[(attempts-1)%addresses.length]);
      if(metadata.expires)metadata.expirySource='Certificado presentado por TLS 1.2';
    }
  }));
  const expiries=[tls?.expires,tlsWww?.expires].filter(Boolean).sort();
  const verified=chain=>chain.state==='pending'?null:chain.state==='ok';
  const chains=[plain,plainWww,apex,www];
  const redirect={apex:verified(plain),www:verified(plainWww),chains:chains.map(({hops,finalUrl,state,error})=>({hops,finalUrl,state,error}))};
  const dnssec=a.ad&&ds.ad&&ds.records.length?'validated':a.status===2&&ds.status===0&&ds.records.length?'suspect':ds.status===0&&!ds.records.length?'unsigned':'unverified';
  const mail=mx.records.some(value=>!/^0\s+\.$/.test(value));
  const txtStatus=(response,pattern)=>response.status===-1||response.status===2?'unverified':
    response.records.some(value=>pattern.test(value.replaceAll('"','').trim()))?'present':'missing';
  const selectTxt=(answer,pattern)=>answer.records.map(value=>value.replaceAll('"','').trim()).filter(value=>pattern.test(value));
  const spfRecords=selectTxt(txt,/^v=spf1\b/i);
  const dmarcRecords=selectTxt(dmarc,/^v=DMARC1\s*;/i);
  const dmarcMode=dmarcRecords.length===1?dmarcRecords[0].match(/(?:^|;)\s*p\s*=\s*(none|quarantine|reject)\s*(?:;|$)/i)?.[1]?.toLowerCase():null;
  const spf=txtStatus(txt,/^v=spf1\b/i);
  const policy=txtStatus(dmarc,/^v=DMARC1\s*;/i);
  const dkimResults=(target.selectors||[]).slice(0,5).map((selector,index)=>({selector,
    state:txtStatus(dkim[index],/(?:^|;)\s*p\s*=\s*[A-Za-z0-9+/]+/i)}));
  const headers=working(apex)?apex.headers:working(www)?www.headers:null;
  const missingHeaders=headers?['strict-transport-security','x-content-type-options','x-frame-options','referrer-policy']
    .filter(name=>!headers[name]):[];
  const describeRedirect=chain=>chain.hops.map(hop=>hop.url+' '+(hop.http??'(sin respuesta)')).join(' → ')+
    (chain.hops.at(-1)?.location?' → '+chain.hops.at(-1).location:'');
  const controls={};
  const add=(code,state,label,evidence)=>{controls[code]={state,label,evidence};};
  add('redirect',chains.some(chain=>chain.state==='warning')?'warning':chains.every(chain=>chain.state==='ok')?'ok':'pending',
    'Redirección HTTPS irregular',chains.map(describeRedirect).join(' · '));
  const dnsOK=a.status===0&&a.records.length&&ns.status===0&&ns.records.length;
  add('dns',dnsOK?'ok':a.status>=0&&ns.status>=0?'warning':'pending','Problema de DNS',
    'Respuestas A: '+a.records.length+' · NS: '+ns.records.length+' · Resolvedor: Google Public DNS');
  add('dnssec',dnssec==='validated'?'ok':['unsigned','suspect'].includes(dnssec)?'warning':'pending','DNSSEC sin validación de extremo a extremo',
    'DS observados: '+ds.records.length+' · Validación de la respuesta A: '+(a.ad?'sí':'no')+' · Respuesta DS: '+ds.status);
  add('spf',spf==='unverified'?'pending':spfRecords.length===1?'ok':mail||spfRecords.length>1?'warning':'pending',
    'Registro SPF irregular',spfRecords.length?spfRecords.join(' · '):'Sin registro SPF observado en el dominio.');
  add('dmarc',policy==='unverified'?'pending':dmarcMode==='none'?'monitoring':dmarcMode?'ok':'warning','DMARC ausente o irregular',
    dmarcMode?'Política publicada: p='+dmarcMode+' · Registros DMARC: '+dmarcRecords.length:
      '_dmarc.'+root+' · Respuesta DNS: '+dmarc.status+' · Registros DMARC reconocidos: '+dmarcRecords.length);
  add('dkim',dkimResults.some(item=>item.state==='missing')?'warning':
    dkimResults.length&&dkimResults.every(item=>item.state==='present')?'ok':'pending','Clave pública DKIM incompleta',
    dkimResults.length?dkimResults.map(item=>item.selector+'._domainkey: '+({present:'clave publicada',missing:'clave ausente',unverified:'consulta inconclusa'})[item.state]).join(' · '):
      'Sin selectores configurados para la consulta.');
  add('headers',!headers?'pending':missingHeaders.length?'warning':'ok','Cabeceras HTTP incompletas',
    !headers?'Sin una respuesta HTTPS utilizable.':missingHeaders.length?'No observadas o inválidas: '+missingHeaders.join(', '):'Cabeceras base observadas en la respuesta HTTPS.');
  const browserPolicies=summarizeBrowserPolicies([{name:'Portada',probe:apex},{name:'Centro de Operaciones',probe:center}]);
  add('csp',browserPolicies.csp,'CSP de aplicación ausente',browserPolicies.cspEvidence);
  add('permissions',browserPolicies.permissions,'Permissions-Policy no observada',browserPolicies.permissionEvidence);
  add('tls',apex.error==='tls'||www.error==='tls'?'warning':tls?.valid&&tlsWww?.valid?'ok':'pending',
    'Error de validación TLS','Sin WWW: '+(tls?.valid?'certificado válido':'sin verificar')+' · WWW: '+(tlsWww?.valid?'certificado válido':'sin verificar'));
  const expiring=expiries[0]&&Date.parse(expiries[0])-Date.now()<=30*86400000;
  const expiryDay=expiries[0]&&new Intl.DateTimeFormat('es-AR',{year:'numeric',month:'2-digit',day:'2-digit',
    timeZone:'America/Argentina/Buenos_Aires'}).format(new Date(expiries[0]));
  add('tls-expiry',expiring?'warning':expiries.length===2?'ok':'pending','Certificado próximo a vencer',
    expiryDay?'Primer vencimiento observado: '+expiryDay:'Sin fecha de vencimiento verificada.');
  const findings=Object.entries(controls).filter(([,item])=>item.state==='warning')
    .map(([code,item])=>({code,label:item.label,detail:item.evidence}));
  const complete=Object.values(controls).every(item=>item.state==='ok');
  return {web,security:{state:findings.length?'warning':complete?'checked':'partial',findings,
    controls,browserPolicies:browserPolicies.checked,
    tls,tlsWww,redirect,dns:{a:a.records,aaaa:aaaa.records,ns:ns.records,mx:mx.records,dnssec,resolver:'Google Public DNS'},
    mail:{configured:mail,spf,dmarc:policy,dkim:dkimResults},headers:headers||null}};
}
