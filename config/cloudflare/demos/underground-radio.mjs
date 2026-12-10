import { openRecord, readSession, sealRecord, sessionCookie } from './session.mjs';

const slug = 'underground-radio';
const base = `/demos/${slug}/`;
const assetPath = `${base}assets/`;
const headers = {
  'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: blob: data:; media-src 'self' https: blob:; connect-src 'self' https:; frame-src https://www.youtube-nocookie.com https://w.soundcloud.com https://www.mixcloud.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
};

function json(value, status = 200, cookie) {
  const result = new Response(JSON.stringify(value), {status, headers: {...headers, 'Content-Type': 'application/json; charset=utf-8'}});
  if (cookie) result.headers.set('Set-Cookie', cookie);
  return result;
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader || !request.headers.get('Content-Type')?.startsWith('application/json')) throw Error();
  const decoder = new TextDecoder();
  let body = '';
  let length = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 180_000) { await reader.cancel(); throw Error(); }
    body += decoder.decode(value, {stream: true});
  }
  return JSON.parse(body + decoder.decode());
}

const safeText = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';

async function serveAsset(request, env, url, file) {
  const media = /\.(?:mp3|webm)$/.test(file);
  const forwarded = new Headers(request.headers);
  const range = media && request.method === 'GET' ? forwarded.get('Range') : null;
  if (media) forwarded.delete('Range');
  const response = await env.ASSETS.fetch(new Request(new URL(`/${slug}/${file}`, url), {method:request.method, headers:forwarded}));
  const result = new Headers(response.headers);
  result.set('X-Robots-Tag', 'noindex, nofollow');
  if (!media || response.status !== 200) return new Response(response.body, {status:response.status, headers:result});
  result.set('Accept-Ranges','bytes');
  if (!range || (forwarded.has('If-Range') && forwarded.get('If-Range') !== result.get('ETag'))) return new Response(response.body, {status:200, headers:result});
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const bytes = await response.arrayBuffer();
  const size = bytes.byteLength;
  const start = match?.[1] ? Number(match[1]) : Math.max(0,size-Number(match?.[2]));
  const end = match?.[1] && match[2] ? Math.min(size-1,Number(match[2])) : size-1;
  result.delete('Content-Encoding');
  if (!match || !Number.isSafeInteger(start) || start >= size || start > end) {
    result.set('Content-Range',`bytes */${size}`);
    result.set('Content-Length','0');
    return new Response(null, {status:416, headers:result});
  }
  result.set('Content-Range',`bytes ${start}-${end}/${size}`);
  result.set('Content-Length',String(end-start+1));
  return new Response(bytes.slice(start,end+1), {status:206, headers:result});
}

export async function undergroundRadio(request, env, url) {
  if (url.pathname === base.slice(0, -1) || url.pathname === `${base}admin`) return new Response(null, {status: 308, headers: {...headers, Location: `${url.pathname}/`}});
  if (['GET', 'HEAD'].includes(request.method) && url.pathname.startsWith(assetPath)) {
    const file = url.pathname.slice(assetPath.length);
    if (!/^[a-z0-9.-]+\.(?:css|js|mjs|mp3|webm|webp|svg)$/.test(file)) return json({error:'Archivo inexistente'}, 404);
    return serveAsset(request, env, url, file);
  }
  if (['GET', 'HEAD'].includes(request.method) && [base, `${base}admin/`].includes(url.pathname)) {
    const content = `<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#070810"><title>${url.pathname.endsWith('/admin/') ? 'Panel · ' : ''}UR Underground Radio</title><link rel="icon" href="${assetPath}logo.svg"><link rel="stylesheet" href="${assetPath}radio.css?v=layout-3"><script type="module" src="${assetPath}radio.mjs?v=layout-2"></script></head><body><div id="app" data-mode="${url.pathname.endsWith('/admin/') ? 'admin' : 'public'}"><p class="loading">Cargando Underground Radio…</p></div><noscript>Activá JavaScript para usar el reproductor y el panel de pruebas.</noscript></body></html>`;
    return new Response(request.method === 'HEAD' ? null : content, {headers: {...headers, 'Content-Type':'text/html; charset=utf-8'}});
  }
  if (request.method === 'GET' && url.pathname === `${base}api/session`) return json({authenticated: Boolean(await readSession(request, env.DEMO_SESSION_KEY, slug))});
  if (request.method !== 'POST' || !url.pathname.startsWith(`${base}api/`)) return json({error:'Ruta inexistente'}, 404);
  if (request.headers.get('Origin') !== url.origin) return json({error:'Origen no autorizado'}, 403);
  const action = url.pathname.slice(`${base}api/`.length);
  let body;
  try { body = await readBody(request); } catch { return json({error:'Solicitud inválida o demasiado grande'}, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({error:'Solicitud inválida'}, 400);
  const secret = env.DEMO_SESSION_KEY;
  if (action === 'login') {
    if (body.user !== 'demo' || body.password !== 'demo2026') return json({error:'Credenciales de demostración incorrectas.'}, 401);
    return json({ok:true}, 200, await sessionCookie({id:crypto.randomUUID(), expires:Date.now()+3600000}, secret, slug, base));
  }
  if (action === 'logout') return json({ok:true}, 200, await sessionCookie(null, secret, slug, base));
  if (!/^[a-f0-9-]{36}$/.test(body.workspace ?? '')) return json({error:'Espacio de prueba inválido'}, 400);
  const context = `${slug}:workspace:${body.workspace}`;
  const stateKey = env.DEMO_RADIO_STATE_KEY;
  if (!stateKey) return json({error:'El almacenamiento de la demostración no está disponible.'}, 503);
  let record = { content:null, messages:[], last:0 };
  if (body.token) {
    try { record = await openRecord(body.token, stateKey, context); }
    catch { return json({error:'El espacio de prueba venció. Restablecé los datos para seguir.', stale:true}, 409); }
  }
  if (action === 'read') return json(record);
  if (action === 'message') {
    const {kind} = body;
    const name = safeText(body.name, 40);
    const message = safeText(body.message, 420);
    if (!['chat','locutores','solicitudes','dedicatorias','contacto'].includes(kind) || !name || !message || body.website) return json({error:'Revisá los campos del mensaje.'}, 400);
    if ([...(record.blocked || []),...(record.content?.blocked || [])].some(alias => alias.toLowerCase() === name.toLowerCase())) return json({error:'Alias bloqueado.'}, 403);
    if (kind === 'chat' && record.content?.settings?.chat === false) return json({error:'El chat está desactivado.'}, 403);
    if (Date.now() - record.last < 3500) return json({error:'Esperá unos segundos antes de volver a enviar.'}, 429);
    record.last = Date.now();
    record.messages = [{id:crypto.randomUUID(), kind, name, message, created:record.last, status:'pending'}, ...record.messages].slice(0, 30);
  } else if (['save','reset','moderate'].includes(action)) {
    if (!await readSession(request, secret, slug)) return json({error:'Volvé a iniciar sesión en el panel.'}, 401);
    if (action === 'reset') record = {content:null, messages:[], last:0};
    if (action === 'save') {
      if (!body.content?.settings || !Array.isArray(body.content.sections) || JSON.stringify(body.content).length > 30_000) return json({error:'La configuración supera el espacio disponible o está incompleta.'}, 400);
      record.content = body.content;
    }
    if (action === 'moderate') {
      const message = record.messages.find(item => item.id === body.id);
      if (!message || !['approve','remove','block'].includes(body.command)) return json({error:'Acción de moderación inválida'}, 400);
      if (body.command === 'approve') message.status = 'approved';
      else record.messages = record.messages.filter(item => body.command === 'block' ? item.name.toLowerCase() !== message.name.toLowerCase() : item.id !== message.id);
      if (body.command === 'block') record.blocked = [...new Set([...(record.blocked || []),message.name.toLowerCase()])].slice(-30);
    }
  } else return json({error:'Ruta inexistente'}, 404);
  return json({...record, token:await sealRecord(record, stateKey, context)});
}
