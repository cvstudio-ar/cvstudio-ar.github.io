import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { bindingSuffix } from './demos/persistent-agenda.mjs';

const run = promisify(execFile);
const directory = new URL('./demos/', import.meta.url);
const sources = JSON.parse(await readFile(new URL('private-agenda-sources.json', directory)));
const config = JSON.parse(await readFile(new URL('wrangler.json', directory)));
for (const [slug, source] of Object.entries(sources)) {
  if (source.profile !== 'servicios') continue;
  const db = config.d1_databases?.find(item => item.binding === 'MASTER_DB_' + bindingSuffix(slug));
  if (!db || db.database_name !== 'cvstudio-demo-' + slug) throw new Error('La base de servicios no coincide con el slug.');
  const isolatedConfig = new URL('private-services/' + slug + '/wrangler.migration.json', directory);
  await writeFile(isolatedConfig, JSON.stringify({
    name:'cvstudio-demo-' + slug, compatibility_date:config.compatibility_date,
    d1_databases:[{...db, migrations_dir:'./migrations'}]
  }));
  try {
    await run(process.argv[2], ['d1','migrations','apply',db.binding,'--remote','--config',isolatedConfig.pathname], {timeout:100000});
  } catch {
    throw new Error(`No se confirmaron las migraciones de la base dedicada de ${slug}.`);
  }
  console.log(`Migraciones verificadas para ${slug}.`);
}
