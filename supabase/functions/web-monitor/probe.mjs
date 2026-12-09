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
    const connected=()=>socket.write(method+' / HTTP/1.1\r\nHost: '+url.hostname+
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
      const received=Object.fromEntries(fields.flatMap(field=>{
        const i=field.indexOf(':');
        return i>0?[[field.slice(0,i).toLowerCase(),field.slice(i+1).trim()]]:[];
      }));
      let expires=null;
      if(secure){
        try {
          const expiry=Date.parse(socket.getPeerCertificate()?.valid_to || '');
          if(Number.isFinite(expiry))expires=new Date(expiry).toISOString();
        } catch { /* This runtime may not expose certificate metadata. */ }
      }
      const headers=['strict-transport-security','content-security-policy','x-content-type-options','x-frame-options','referrer-policy','permissions-policy'];
      const observed=Object.fromEntries(headers.map(name=>[name,Boolean(received[name])]));
      if (/\bframe-ancestors\b/i.test(received['content-security-policy']||'')) observed['x-frame-options']=true;
      done({http:code,ms:Math.round(performance.now()-started),location:received.location,
        headers:observed,tls:secure?{valid:socket.authorized===true,expires}:null});
    });
    const timer=setTimeout(()=>done(failure('timeout')),6500);
    socket.on('close',()=>{clearTimeout(timer);resolve(failure('network'));});
    socket.on('error',error=>{
      const code=String(error.code || '');
      done(failure(/CERT|SSL|TLS|SELF_SIGNED/i.test(code+' '+error.message)?'tls':'network'));
    });
  });
}
function stripped(result) {
  const {location,...safe}=result;
  return safe;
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
  const root=target.hostname;
  if (!approved.has(root)) throw new Error('Target not approved');
  const allowed=new Set([root,'www.'+root]);
  let cache=new Map();
  const resolve=(name,type)=>{
    const key=name+' '+type;
    if(!cache.has(key))cache.set(key,dns(name,type));
    return cache.get(key);
  };
  async function single(url,attempt=0) {
    if (!allowed.has(url.hostname) || !['http:','https:'].includes(url.protocol) || url.port || url.username || url.password ||
        url.pathname!=='/' || url.search) {
      return failure('redirect_blocked');
    }
    const resolved=await resolve(url.hostname,'A');
    if (resolved.records.some(address=>!publicIPv4(address))) return failure('address_blocked');
    if (!resolved.records.length) return failure(resolved.status===-1?'resolver':'dns');
    const address=resolved.records[attempt%resolved.records.length];
    const first=await request(url,address);
    return first.http===405||first.http===501?request(url,address,'GET'):first;
  }
  async function follow(host,attempt) {
    let url=new URL('https://'+host+'/');
    const began=performance.now();
    let initial;
    for(let hop=0;hop<4;hop++){
      const response=await single(url,attempt);
      initial ||= response;
      if (![301,302,303,307,308].includes(response.http) || !response.location) {
        return {...stripped(response),firstHttp:initial.http,firstTls:initial.tls,finalHost:url.hostname,
          ms:Math.round(performance.now()-began)};
      }
      try {
        url=new URL(response.location,url);
        if (url.protocol!=='https:' || !allowed.has(url.hostname)) return {...failure('redirect_blocked'),firstHttp:initial.http,firstTls:initial.tls};
      } catch { return failure('redirect_blocked'); }
    }
    return failure('redirect_loop');
  }
  const working=result=>result.http>=200&&result.http<400;
  const negative=result=>!working(result)&&(!result.http || result.http>=500);
  let [apex,www] = await Promise.all([follow(root,0),follow('www.'+root,0)]);
  let state=working(apex)&&working(www)?'online':'warning', attempts=1;
  if (negative(apex)&&negative(www)) {
    const first=apex.error, firstWww=www.error;
    await new Promise(done=>setTimeout(done,1600));
    cache=new Map();
    [apex,www]=await Promise.all([follow(root,1),follow('www.'+root,1)]);
    attempts=2;
    const observable=result=>!['resolver','address_blocked','redirect_blocked','redirect_loop'].includes(result.error);
    state=negative(apex)&&negative(www)&&observable(apex)&&observable(www)&&
      !['resolver','address_blocked'].includes(first)&&!['resolver','address_blocked'].includes(firstWww)
      ? 'down':working(apex)&&working(www)?'online':'warning';
  }
  const web={state,attempts,apex,www};
  if (!target.security) return {web};
  const [plain,plainWww,a,aaaa,ns,mx,txt,dmarc,ds,wwwA,...dkim] = await Promise.all([
    single(new URL('http://'+root+'/')),single(new URL('http://www.'+root+'/')),
    ...['A','AAAA','NS','MX','TXT'].map(type=>resolve(root,type)),resolve('_dmarc.'+root,'TXT'),resolve(root,'DS'),resolve('www.'+root,'A'),
    ...(target.selectors||[]).slice(0,5).map(selector=>/^[A-Za-z0-9_-]{1,63}$/.test(selector)?resolve(selector+'._domainkey.'+root,'TXT'):Promise.resolve({status:-1,records:[]}))
  ]);
  const redirectOK=(response,host)=>{
    try { const redirect=new URL(response.location,'http://'+host); return response.http>=300&&response.http<400&&redirect.protocol==='https:'&&allowed.has(redirect.hostname)&&!redirect.port; }
    catch { return false; }
  };
  const findings=[];
  const add=(code,label,detail)=>findings.push({code,label,detail});
  const tls=apex.firstTls||apex.tls;
  const tlsWww=www.firstTls||www.tls;
  await Promise.all([[tls,root,a.records],[tlsWww,'www.'+root,wwwA.records]].map(async ([metadata,host,addresses])=>{
    if(metadata?.valid&&!metadata.expires&&addresses.length&&addresses.every(publicIPv4)){
      metadata.expires=await tls12Expiry(host,addresses[(attempts-1)%addresses.length]);
      if(metadata.expires)metadata.expirySource='Certificado presentado por TLS 1.2';
    }
  }));
  if (apex.error==='tls'||www.error==='tls') add('tls','Error de validación TLS','Falló la autenticación del certificado o la negociación TLS.');
  const expiries=[tls?.expires,tlsWww?.expires].filter(Boolean).sort();
  if (expiries[0] && Date.parse(expiries[0])-Date.now()<=30*86400000) {
    add('tls-expiry','Certificado próximo a vencer','Uno de los certificados vence dentro de los próximos 30 días.');
  }
  const redirect={apex:plain.http?redirectOK(plain,root):null,www:plainWww.http?redirectOK(plainWww,'www.'+root):null};
  if (redirect.apex===false||redirect.www===false) add('redirect','Redirección HTTPS irregular','La versión HTTP de una o ambas variantes no redirige directamente a HTTPS autorizado.');
  const dnssec=a.ad?'validated':a.status===2&&ds.status===0&&ds.records.length?'suspect':ds.status===0&&!ds.records.length?'unsigned':'unverified';
  if (dnssec==='suspect'||a.status>=0&&(a.status!==0||!a.records.length)||ns.status>=0&&(ns.status!==0||!ns.records.length))
    add('dns','Problema de DNS','La resolución de la web, la delegación o la validación DNSSEC requiere revisión.');
  if (dnssec==='unsigned') add('dnssec','DNSSEC sin delegación firmada','La consulta de DS no devolvió una delegación firmada.');
  const mail=mx.records.some(value=>!/^0\s+\.$/.test(value));
  const txtStatus=(response,pattern)=>response.status===-1||response.status===2?'unverified':
    response.records.some(value=>pattern.test(value.replaceAll('"','').trim()))?'present':'missing';
  const spf=txtStatus(txt,/^v=spf1\b/i);
  const policy=txtStatus(dmarc,/^v=DMARC1\s*;/i);
  const dkimResults=(target.selectors||[]).slice(0,5).map((selector,index)=>({selector,
    state:txtStatus(dkim[index],/(?:^|;)\s*p\s*=\s*[A-Za-z0-9+/]+/i)}));
  if (mail&&(spf==='missing'||policy==='missing'||dkimResults.some(item=>item.state==='missing'))) {
    add('mail','Autenticación de correo incompleta','Falta al menos un registro esperado para un dominio con correo o un selector DKIM configurado.');
  }
  const headers=apex.headers || www.headers;
  if (headers && (!headers['strict-transport-security']||!headers['content-security-policy']||!headers['x-content-type-options'])) {
    add('headers','Cabeceras HTTP incompletas','Falta HSTS, Content-Security-Policy o X-Content-Type-Options en la respuesta evaluada.');
  }
  const complete=Boolean(tls?.valid&&tls?.expires&&tlsWww?.valid&&tlsWww?.expires&&headers&&redirect.apex&&redirect.www&&
    a.status===0&&ns.status===0&&ds.status===0&&mx.status===0&&dnssec!=='unverified'&&
    (!mail||spf!=='unverified'&&policy!=='unverified'&&dkimResults.length&&dkimResults.every(item=>item.state!=='unverified')));
  return {web,security:{state:findings.length?'warning':complete?'checked':'partial',findings,
    tls,tlsWww,redirect,dns:{a:a.records,aaaa:aaaa.records,ns:ns.records,mx:mx.records,dnssec,resolver:'Google Public DNS'},
    mail:{configured:mail,spf,dmarc:policy,dkim:dkimResults},headers:headers||null}};
}
