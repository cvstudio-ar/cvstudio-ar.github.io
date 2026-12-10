import { appendFileSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';

const workerName = 'cvstudio-demos';
const configPath = fileURLToPath(new URL('./demos/wrangler.json', import.meta.url));
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function verifyExistingWorker() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !/^[0-9a-f]{32}$/i.test(account ?? '')) {
    throw new Error('Falta configurar el token exclusivo de demos o el ID de cuenta.');
  }
  let response;
  try {
    response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${workerName}/settings`, {
      headers: { Authorization: `Bearer ${token}` },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error('Cloudflare no respondió a la comprobación del Worker existente.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success !== true) {
    throw new Error(`No se confirmó acceso al Worker existente ${workerName} (HTTP ${response.status}).`);
  }
  console.log(`Lectura autorizada para ${workerName}.`);
}

function validateConfig() {
  if (process.env.DEMO_OPERATION === 'publicar' && process.env.DEMO_CONFIRM !== 'true') {
    throw new Error('Seleccioná la confirmación explícita para publicar en cvstudio-demos.');
  }
  let content;
  try {
    content = readFileSync(configPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT' && process.env.DEMO_OPERATION === 'validar') {
      console.log('Pendiente de alta: todavía no existe la configuración del Worker de demos. Se omitió la compilación.');
      return false;
    }
    throw new Error('No se pudo leer config/cloudflare/demos/wrangler.json.');
  }
  let config;
  try {
    config = JSON.parse(content);
  } catch {
    throw new Error('La configuración del Worker de demos debe ser JSON válido.');
  }

  const allowed = new Set(['$schema', 'name', 'main', 'compatibility_date', 'compatibility_flags', 'workers_dev', 'preview_urls', 'assets', 'd1_databases', 'r2_buckets']);
  if (config?.name !== workerName || config.workers_dev !== false || config.preview_urls !== false || Object.keys(config).some(key => !allowed.has(key))) {
    throw new Error('Configuración ajena al Worker de demos o con opciones fuera del alcance del flujo.');
  }

  const base = realpathSync(dirname(configPath));
  const entry = typeof config.main === 'string' && !isAbsolute(config.main) ? resolve(base, config.main) : null;
  const relativeEntry = entry && relative(base, realpathSync(entry));
  if (!relativeEntry || relativeEntry === '..' || relativeEntry.startsWith(`..${sep}`) || isAbsolute(relativeEntry) || !statSync(entry).isFile()) {
    throw new Error('El punto de entrada debe ser un archivo dentro del directorio del Worker.');
  }
  if (config.assets && (config.assets.directory !== './public' || realpathSync(resolve(base, 'public')) !== resolve(base, 'public'))) {
    throw new Error('Los assets deben salir del directorio ./public del Worker.');
  }
  for (const database of config.d1_databases ?? []) {
    if (!uuid.test(database.database_id ?? '') || !/^cvstudio-demo-[a-z0-9-]+$/.test(database.database_name ?? '') || database.remote || database.preview_database_id) {
      throw new Error('Cada binding D1 requiere nombre cvstudio-demo-* e ID de una base de demo existente.');
    }
  }
  for (const bucket of config.r2_buckets ?? []) {
    if (!/^cvstudio-demo-[a-z0-9-]+$/.test(bucket.bucket_name ?? '') || bucket.remote || bucket.preview_bucket_name) {
      throw new Error('Cada binding R2 requiere un bucket cvstudio-demo-* existente.');
    }
  }
  console.log(`Configuración lista para validar ${workerName} (${basename(configPath)}).`);
  return true;
}

try {
  if (process.argv[2] === 'verificar-worker') {
    await verifyExistingWorker();
  } else {
    const configured = validateConfig();
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `configurado=${configured}\n`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
