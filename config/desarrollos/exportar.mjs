import { cp, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [slug, output]=process.argv.slice(2);
if(slug!=='underground-radio'||!output)throw Error('Uso: node config/desarrollos/exportar.mjs underground-radio <directorio-nuevo>');
const source=fileURLToPath(new URL('../cloudflare/demos/',import.meta.url));
const target=resolve(output);
await mkdir(target);
for(const file of ['underground-radio.mjs','session.mjs']) await cp(join(source,file),join(target,file));
await mkdir(join(target,'public'));
await cp(join(source,'public',slug),join(target,'public',slug),{recursive:true});
await writeFile(join(target,'worker.mjs'),`import {undergroundRadio} from './underground-radio.mjs';\nexport default {fetch(request, env) { return undergroundRadio(request, env, new URL(request.url)); }};\n`);
await writeFile(join(target,'wrangler.local.json'),JSON.stringify({name:'ur-radio-entrega-local',main:'worker.mjs',compatibility_date:'2026-12-10',workers_dev:false,preview_urls:false,assets:{directory:'./public',binding:'ASSETS',run_worker_first:true}},null,2)+'\n');
await writeFile(join(target,'ENTREGA.md'),`# Underground Radio · paquete de demostración\n\nIncluye código, archivos multimedia autorizados y configuración local. La demo tiene datos ilustrativos en el código y cifrado de estado por navegador. El paquete no contiene un volcado de producción.\n\nValidación de código: \`npx wrangler@4.172.1 deploy --config wrangler.local.json --dry-run\`. Entrada local: \`/demos/underground-radio/\`.\n\nPara convertirlo en una entrega real, eliminá el login público y la información ilustrativa. Reemplazá el estado de demo por D1 y las cargas que deban compartirse por almacenamiento R2 dedicado. Configurá autenticación del cliente y su stream autorizado. Generá secretos propios en el destino. No copies sesiones ni variables del Worker compartido.\n`);
console.log('Exportación de código y activos de la demo preparada.');
