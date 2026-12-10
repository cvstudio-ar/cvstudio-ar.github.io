import { readSession, sessionCookie } from './session.mjs';
import { undergroundRadio } from './underground-radio.mjs';
import registry from './registry.json';
import privateAgendas from './private-agendas.generated.json';

// Los slugs registrados se publican debajo de la única ruta /demos/ de la zona.
const demos = new Map([['agenda-de-estudio', {
  title: 'Agenda de estudio',
  slots: ['Lunes · 10:00', 'Miércoles · 14:30', 'Viernes · 16:00'],
}], ...Object.entries(privateAgendas)]);
const escapeHtml = value => value.replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[char]);

const style = `*{box-sizing:border-box}body{margin:0;background:#0b1321;color:#eef3fc;font:16px/1.55 system-ui,sans-serif}main{max-width:59rem;margin:auto;padding:clamp(1.25rem,5vw,4rem)}main.master-qa{max-width:none;width:95%;padding-inline:0} .hero{padding:clamp(1.5rem,6vw,4rem);border:1px solid #344765;border-radius:1.5rem;background:radial-gradient(ellipse at 100% 0,#244891,transparent 70%),#131f31;box-shadow:0 1.5rem 4rem #04091280}.lead{max-width:38rem;color:#cbd9ee}h1{font-size:clamp(2.25rem,7vw,4.3rem);line-height:1.06;margin:.5rem 0 1.25rem}a{color:#a9ccff}.label{color:#bad3ff;font-weight:650}form,article{margin-top:1.25rem}article{display:flex;align-items:center;justify-content:space-between;gap:1rem;background:#182537;border:1px solid #354662;border-radius:.75rem;padding:1rem}article form{margin:0}label,input,button{display:block}input,button,.button{border-radius:.55rem;padding:.7rem 1rem;font:inherit}input{margin:.3rem 0 1rem;background:#0b1321;color:#eef3fc;border:1px solid #6c80a1;width:min(100%,20rem)}button,.button{border:1px solid #719ce7;background:#204b98;color:white;cursor:pointer;text-decoration:none;display:inline-block;font-weight:650}:focus-visible{outline:2px solid #c5ddff;outline-offset:4px}.status{color:#b9cae2}.actions{display:flex;gap:.75rem;flex-wrap:wrap}footer{margin-top:2rem;color:#b9cae2}@media(max-width:36rem){main.master-qa{width:calc(100% - 2rem)}article{align-items:flex-start;flex-direction:column}}`;

const headers = {
  'Cache-Control': 'private, no-store',
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

function page(title, content, status = 200, wide = false) {
  return new Response(`<!doctype html><html lang="es-AR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)} | CVStudio</title><style>${style}</style><main${wide?' class="master-qa"':''}>${content}<footer>Demostración de CVStudio Argentina · Datos de prueba</footer></main></html>`, { status, headers });
}

function redirect(location, cookie) {
  const response = new Response(null, { status: 303, headers: { ...headers, Location: location } });
  if (cookie) response.headers.set('Set-Cookie', cookie);
  return response;
}

function publicPage(demo, base) {
  return page(demo.title, `<section class="hero"><div class="label">Demostración interactiva</div><h1>${escapeHtml(demo.title)}</h1><p class="lead">Probá cómo se gestionan los horarios de un estudio. Los cambios que hagas quedan en esta sesión de prueba.</p><a class="button" href="${base}admin/">Abrir panel de demostración</a></section>`, 200, base!=='/demos/agenda-de-estudio/');
}

function loginPage(base, invalid = false) {
  return page('Ingresar a la demo', `<a href="${base}">Volver a la portada</a><h1>Panel de agenda</h1><p>Usuario <strong>demo</strong> · Contraseña <strong>demo2026</strong></p>${invalid ? '<p role="alert">Revisá las credenciales de demostración.</p>' : ''}<form method="post" action="${base}admin/login/"><label>Usuario<input name="usuario" autocomplete="username" required maxlength="32"></label><label>Contraseña<input type="password" name="clave" autocomplete="current-password" required maxlength="32"></label><button>Ingresar</button></form>`, invalid ? 401 : 200);
}

function adminPage(demo, base, session) {
  const rows = demo.slots.map((slot, index) => {
    const reserved = session.slots.includes(index);
    return `<article><div><strong>${escapeHtml(slot)}</strong><div class="status" data-slot="${index}">${reserved ? 'Reservado' : 'Disponible'}</div></div><form method="post" action="${base}admin/cambiar/"><input type="hidden" name="turno" value="${index}"><button aria-label="${reserved ? 'Liberar' : 'Reservar'} ${escapeHtml(slot)}">${reserved ? 'Liberar' : 'Reservar'}</button></form></article>`;
  }).join('');
  return page('Panel de agenda', `<a href="${base}">Volver a la portada</a><h1>Turnos de prueba</h1><p>Reservá o liberá un horario. Los cambios se aplican solo a esta sesión.</p>${rows}<div class="actions"><form method="post" action="${base}admin/reiniciar/"><button>Reiniciar datos de prueba</button></form><form method="post" action="${base}admin/salir/"><button>Cerrar sesión</button></form></div>`);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const match = /^\/demos\/([a-z0-9-]+)(\/.*)?$/.exec(url.pathname);
    const registered = match && (Object.hasOwn(registry,match[1]) ? registry[match[1]] : {
      active:Object.hasOwn(privateAgendas,match[1]), worker:'agenda',
    });
    if (!registered?.active) return page('Ruta no disponible', '<h1>Demostración no disponible</h1>', 404);
    if (registered.worker === 'radio') return undergroundRadio(request, env, url);
    const demo = match && demos.get(match[1]);
    if (!demo) return page('Ruta no disponible', '<h1>Demostración no disponible</h1>', 404);
    const slug = match[1];
    const base = `/demos/${slug}/`;
    const suffix = match[2] ?? '';
    if (request.method === 'GET') {
      if (!suffix) return redirect(base);
      if (suffix === '/') return publicPage(demo, base);
      if (suffix === '/admin') return redirect(`${base}admin/`);
      if (suffix === '/admin/') {
        const session = await readSession(request, env.DEMO_SESSION_KEY, slug);
        return session ? adminPage(demo, base, session) : loginPage(base);
      }
    }
    const operations = ['/admin/login/', '/admin/cambiar/', '/admin/reiniciar/', '/admin/salir/'];
    if (!operations.includes(suffix) || request.method !== 'POST') return page('Ruta no disponible', '<h1>Ruta no disponible</h1>', 404);
    if (request.headers.get('Origin') !== url.origin) return page('Origen inválido', '<h1>Solicitud rechazada</h1>', 403);
    const target = `${base}admin/`;
    if (suffix === '/admin/salir/') return redirect(target, await sessionCookie(null, env.DEMO_SESSION_KEY, slug, base));
    let form;
    try {
      const contentType = request.headers.get('Content-Type') ?? '';
      if (!contentType.startsWith('application/x-www-form-urlencoded')) throw new Error();
      const reader = request.body?.getReader();
      const decoder = new TextDecoder();
      let body = '';
      let length = 0;
      while (reader) {
        const {done, value} = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > 512) { await reader.cancel(); throw new Error(); }
        body += decoder.decode(value, {stream: true});
      }
      form = new URLSearchParams(body + decoder.decode());
    } catch {
      return page('Solicitud inválida', '<h1>Solicitud inválida</h1>', 400);
    }
    if (suffix === '/admin/login/') {
      if (form.get('usuario') !== 'demo' || form.get('clave') !== 'demo2026') return loginPage(base, true);
      const initial = { id: crypto.randomUUID(), expires: Date.now() + 3600000, slots: [] };
      return redirect(target, await sessionCookie(initial, env.DEMO_SESSION_KEY, slug, base));
    }
    const session = await readSession(request, env.DEMO_SESSION_KEY, slug);
    if (!session) return page('Sesión requerida', `<h1>Sesión requerida</h1><a href="${target}">Ingresar</a>`, 401);
    if (suffix === '/admin/reiniciar/') session.slots = [];
    if (suffix === '/admin/cambiar/') {
      const index = form.get('turno');
      if (!/^[0-9]$/.test(index ?? '') || !demo.slots[Number(index)]) return page('Turno inválido', '<h1>Turno inválido</h1>', 400);
      const slot = Number(index);
      session.slots = session.slots.includes(slot) ? session.slots.filter(value => value !== slot) : [...session.slots, slot];
    }
    return redirect(target, await sessionCookie(session, env.DEMO_SESSION_KEY, slug, base));
  },
};
