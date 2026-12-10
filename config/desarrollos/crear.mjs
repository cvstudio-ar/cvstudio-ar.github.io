import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const [type, slug, target] = process.argv.slice(2);
const here = fileURLToPath(new URL('.', import.meta.url));
const profiles = JSON.parse(await readFile(join(here, 'perfiles.json'), 'utf8'));
if (!Object.hasOwn(profiles,type) || !slugPattern.test(slug ?? '') || slug.length>40 || !target) {
  throw new Error(`Uso: node config/desarrollos/crear.mjs <${Object.keys(profiles).join('|')}> <slug> <directorio-nuevo>`);
}
const destination = resolve(target);
await mkdir(destination);
await cp(join(here,'plantilla'),destination,{recursive:true});
const [name, entity, callToAction] = profiles[type];
await writeFile(join(destination,'proyecto.json'),JSON.stringify({slug,type,name,entity,callToAction},null,2)+'\n');
await writeFile(join(destination,'wrangler.local.json'),JSON.stringify({name:`cvstudio-${slug}-local`,main:'worker.mjs',compatibility_date:'2026-12-10',workers_dev:false,preview_urls:false,assets:{directory:'./public',binding:'ASSETS'},d1_databases:[{binding:'DB',database_name:`cvstudio-demo-${slug}`,database_id:randomUUID()}],r2_buckets:[{binding:'FILES',bucket_name:`cvstudio-demo-${slug}`}]},null,2)+'\n');
console.log(`Plantilla ${type} creada en ${destination}. El archivo Wrangler generado es para emulación local.`);
