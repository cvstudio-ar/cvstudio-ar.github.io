import {report,required} from './project-checks.mjs';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

export const origin = 'https://cvstudio.com.ar';
const paths = await readFile(new URL('./demos/private-agenda-sources.json', import.meta.url), 'utf8');
const sources = JSON.parse(paths);
const sourceSlugs = Object.keys(sources);
const clients = new Map([
  ['agenda-de-estudio', /Agenda de estudio/i],
  ['underground-radio', /Underground Radio/i],
  ['myn-styl', /MyN Styl/i],
  ...sourceSlugs.map(slug=>[slug,sources[slug].profile === 'servicios' ? /<main[^>]+id="contenido"/i : /Demostración de CVStudio Argentina/i]),
]);
const adminMarkers = new Map([
  ['myn-styl', /<title>Administración · MyN Styl/i],
  ['underground-radio', /data-mode="admin"/],
]);

export async function checkRelease(request=fetch, retries=5) {
  async function get(path, expected, headers={}) {
    for (let attempt=1; attempt<=retries; attempt++) {
      try {
        const response=await request(origin+path, {
          headers:{'Cache-Control':'no-cache', ...headers}, redirect:'manual', signal:AbortSignal.timeout(10000),
        });
        if (response.status===200 && /\btext\/html\b/i.test(response.headers.get('Content-Type') || '') &&
            expected.test(await response.text())) return;
      } catch { /* A transient connection error consumes a retry. */ }
      if (attempt<retries) await delay(2500);
    }
    throw new Error(`No se verificó el contenido esperado en ${path}.`);
  }
  const checks=await Promise.allSettled([
    get('/centro-operaciones-prueba/',/Centro de Operaciones/i),
    ...[...clients].flatMap(([slug, marker])=>[
      get(`/demos/${slug}/`, marker),
      get(`/demos/${slug}/admin/`, adminMarkers.get(slug) ?? /name="usuario"/),
    ]),
  ]);
  let blocked=checks[0].status==='rejected', passed=0;
  for(const [i,slug] of [...clients.keys()].entries()){
    const failed=['portada','panel'].filter((_,j)=>checks[1+i*2+j].status==='rejected');
    if(!failed.length){passed++;continue;}
    blocked ||= required(slug);
    await report(slug,'HTTP sin confirmar',failed.join(' y '),required(slug)?'error':'warning');
  }
  if(blocked||!passed)throw Error('No se confirmó el Centro o una ruta requerida.');
  console.log('HTTPS y HTML comprobados en el Centro y '+passed+' de '+clients.size+' demos.');
  if (!sourceSlugs.includes('master-qa')) return;

  const pilot='/demos/master-qa/';
  async function post(suffix, body='', cookie='') {
    const response=await request(origin+pilot+'admin/'+suffix+'/', {
      method:'POST', redirect:'manual', signal:AbortSignal.timeout(10000),
      headers:{Origin:origin, 'Content-Type':'application/x-www-form-urlencoded', ...(cookie?{Cookie:cookie}:{})},
      body,
    });
    const setCookie=response.headers.get('Set-Cookie') || '';
    if (response.status!==303 || response.headers.get('Location')!==pilot+'admin/' ||
        !setCookie.startsWith('__Secure-cvstudio_demo=') || !setCookie.includes('Path='+pilot) ||
        !/; HttpOnly; Secure; SameSite=Strict$/i.test(setCookie)) throw new Error(`No se pudo verificar la operación ${suffix} del piloto.`);
    return setCookie;
  }
  const value=cookie=>cookie.split(';',1)[0];
  const available=/data-slot="0">Disponible/;
  const reserved=/data-slot="0">Reservado/;
  const credentials='usuario=demo&clave=demo2026';
  let first=value(await post('login',credentials));
  let second=value(await post('login',credentials));
  try {
    await get(pilot+'admin/', available, {Cookie:first});
    first=value(await post('cambiar','turno=0',first));
    await get(pilot+'admin/', reserved, {Cookie:first});
    await get(pilot+'admin/', available, {Cookie:second});
    await get('/demos/agenda-de-estudio/admin/', /usuario/i, {Cookie:first});
    first=value(await post('reiniciar','',first));
    await get(pilot+'admin/', available, {Cookie:first});
    const erased=await post('salir','',first);
    if (!erased.includes('Max-Age=0')) throw new Error('El cierre de sesión del piloto no venció la cookie.');
    first='';
    await get(pilot+'admin/', /name="usuario"/);
    console.log('Piloto comprobado: inicio, cambio persistente, dos sesiones, separación por slug, reinicio y salida.');
  } finally {
    await Promise.allSettled([first,second].filter(Boolean).map(cookie=>post('salir','',cookie)));
  }
}

if (process.argv[1]?.endsWith('check-demo-release.mjs')) await checkRelease();
