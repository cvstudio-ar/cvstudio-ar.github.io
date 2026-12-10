const encoder = new TextEncoder();
const decoder = new TextDecoder();
const cookieName = '__Secure-cvstudio_demo';

function decode(value) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
}

async function keyFor(secret) {
  return crypto.subtle.importKey('raw', decode(secret), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function readSession(request, secret, slug) {
  const match = /(?:^|;\s*)__Secure-cvstudio_demo=([A-Za-z0-9_-]{40,1100})(?=;|$)/.exec(request.headers.get('Cookie') ?? '');
  if (!match) return null;
  try {
    const session = await openRecord(match[1], secret, slug);
    return session.expires > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export async function openRecord(value, secret, context) {
  const bytes = decode(value);
  const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: encoder.encode(context) }, await keyFor(secret), bytes.slice(12));
  return JSON.parse(decoder.decode(raw));
}

export async function sealRecord(record, secret, context) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(context) }, await keyFor(secret), encoder.encode(JSON.stringify(record)));
  const packed = new Uint8Array(iv.length + cipher.byteLength);
  packed.set(iv);
  packed.set(new Uint8Array(cipher), iv.length);
  let binary = '';
  for (let index = 0; index < packed.length; index += 8192) binary += String.fromCharCode(...packed.subarray(index, index + 8192));
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function sessionCookie(session, secret, slug, path) {
  const attributes = `Path=${path}; HttpOnly; Secure; SameSite=Strict`;
  if (!session) return `${cookieName}=; Max-Age=0; ${attributes}`;
  const packed = await sealRecord(session, secret, slug);
  const lifetime = Math.max(0, Math.floor((session.expires - Date.now()) / 1000));
  return `${cookieName}=${packed}; Max-Age=${lifetime}; ${attributes}`;
}
