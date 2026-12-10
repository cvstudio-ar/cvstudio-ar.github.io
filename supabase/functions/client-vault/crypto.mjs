const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal:true});
const decode = value => Uint8Array.from(atob(value), digit => digit.charCodeAt(0));
const encode = value => btoa(String.fromCharCode(...new Uint8Array(value)));
const extra = (target,id) => encoder.encode('cvstudio:client-vault:v1:'+target+':'+id);

export function vaultCrypto(config) {
  const {current,keys}=JSON.parse(config || '{}');
  if (!keys || !/^v[0-9]{1,5}$/.test(current) || !Object.hasOwn(keys,current)) throw Error('Invalid key configuration');
  const keyring=new Map();
  for (const [id,value] of Object.entries(keys)) {
    if(!/^v[0-9]{1,5}$/.test(id) || typeof value!=='string') throw Error('Invalid key configuration');
    const bytes=decode(value);
    if(bytes.length!==32) throw Error('Invalid key length');
    keyring.set(id,crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']));
    bytes.fill(0);
  }
  async function encrypt(target,id,password) {
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=encoder.encode(password);
    try{
      const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:extra(target,id)},await keyring.get(current),data);
      return {kid:current,iv:encode(iv),data:encode(sealed)};
    } finally {data.fill(0);}
  }
  async function decrypt(target,id,sealed) {
    const key=keyring.get(sealed.kid);
    if(!key)throw Error('Unknown key version');
    const clear=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(sealed.iv),additionalData:extra(target,id)},await key,decode(sealed.data)));
    try {return decoder.decode(clear);} finally {clear.fill(0);}
  }
  return {encrypt,decrypt};
}
