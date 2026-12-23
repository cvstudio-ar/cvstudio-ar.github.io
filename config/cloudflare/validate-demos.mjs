import { appendFileSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { bindingSuffix } from './demos/persistent-agenda.mjs';

const workerName = 'cvstudio-demos';
const configPath = fileURLToPath(new URL('./demos/wrangler.json', import.meta.url));
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function storedCredential(slug){
  const issuer=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  if(issuer.protocol!=='https:')throw new Error('Emisor de GitHub inválido.');
  issuer.searchParams.set('audience','cvstudio-demo-vault');
  const oidc=await fetch(issuer,{headers:{Authorization:`Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}`},
    redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!oidc.ok)throw new Error(`GitHub no confirmó la identidad para la bóveda (HTTP ${oidc.status}).`);
  const {value}=await oidc.json();
  const answer=await fetch('https://eqepkoegzyqklpxkrkhm.supabase.co/functions/v1/demo-vault-register',{
    method:'POST',headers:{Authorization:`Bearer ${value}`,'Content-Type':'application/json'},
    body:JSON.stringify({slug,operation:'status'}),redirect:'error',signal:AbortSignal.timeout(12000),
  });
  if(!answer.ok)throw new Error(`No se comprobó la bóveda de ${slug} (HTTP ${answer.status}).`);
  const {prepared}=await answer.json();
  if(typeof prepared!=='boolean')throw new Error('La bóveda devolvió un estado inválido.');
  return prepared;
}

async function verifyExistingWorker() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !/^[0-9a-f]{32}$/i.test(account ?? '')) {
    throw new Error('Falta configurar el token exclusivo de demos o el ID de cuenta.');
  }
  const api = async (path, body) => {
    try {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/${path}`, {
        method: body ? 'POST' : 'GET',
        body: body && JSON.stringify(body),
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
      const json = await response.json().catch(() => null);
      return { status: response.status, result: response.ok && json?.success === true ? json.result : null };
    } catch {
      return { status: 0, result: null };
    }
  };
  const settings = await api(`scripts/${workerName}/settings`);
  if (!settings.result) {
    throw new Error(`No se confirmó acceso al Worker existente ${workerName} (HTTP ${settings.status}).`);
  }
  console.log(`Lectura autorizada para ${workerName} (HTTP ${settings.status}).`);
  if (['historial','comprobar-version'].includes(process.argv[2])) {
    const history=await api(`scripts/${workerName}/deployments`);
    const deployments=history.result?.deployments ?? history.result;
    if (!Array.isArray(deployments)) throw new Error(`No se pudo consultar el historial (HTTP ${history.status}).`);
    const versions=deployments.flatMap(deployment => Array.isArray(deployment.versions) ? deployment.versions : []);
    if (process.argv[2]==='comprobar-version') {
      const target=process.env.DEMO_VERSION;
      if (!uuid.test(target??'')||!versions.some(version=>version.version_id===target)) throw new Error('La versión indicada no figura en el historial reciente de cvstudio-demos.');
      const version=await api(`scripts/${workerName}/versions/${target}`);
      if (!version.result) throw new Error(`La versión ya no está disponible (HTTP ${version.status}).`);
      console.log('Versión histórica comprobada.');
    } else {
      const lines=versions.map(version=>version.version_id).filter(id=>uuid.test(id)).slice(0,15);
      for (const id of lines) console.log(`Versión desplegada: ${id}`);
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,`### Historial de cvstudio-demos\n\n${lines.map(id=>'- '+id).join('\n')}\n`);
    }
    return;
  }
  if (process.argv[2] === 'preparar-secretos') {
    // Sólo versions upload. La configuración base y las rutas no se modifican.
    validateConfig();
    const local = JSON.parse(readFileSync(configPath, 'utf8'));
    const {bindings, observability} = settings.result;
    const sub = (await api('scripts/cvstudio-demos/subdomain')).result;
    if (typeof sub?.enabled !== 'boolean' || sub.previews_enabled !== false ||
        observability?.enabled !== true || observability.logs?.enabled !== true ||
        observability.logs.invocation_logs !== false || observability.traces?.enabled !== false) {
      throw new Error('Estado de privacidad o de acceso inesperado.');
    }
    const databases = local.d1_databases ?? [];
    const buckets = local.r2_buckets ?? [];
    for (const b of bindings) {
      if (b.type === 'd1' && !databases.some(d => d.binding === b.name && d.database_id === b.id && b.id === b.database_id))
        throw new Error('Diferencia en una vinculación D1 existente.');
      if (b.type === 'r2_bucket' && !buckets.some(r => r.binding === b.name && r.bucket_name === b.bucket_name))
        throw new Error('Diferencia en una vinculación R2 existente.');
    }
    // Wrangler reconstruye database_name desde el alias. El UUID determina el destino.
    for (const d of databases) {
      if (bindings.some(b => b.type === 'd1' && b.name === d.binding && b.id === d.database_id))
        d.database_name = d.binding;
    }
    local.workers_dev = sub.enabled;
    local.observability = {enabled:true,logs:{enabled:true,invocation_logs:false}};
    writeFileSync(resolve(dirname(configPath),'upload.json'), JSON.stringify(local), {flag:'wx',mode:0o600});
    if (!process.env.DEMO_SECRETS_FILE || !Array.isArray(settings.result.bindings)) throw new Error('No se pudieron verificar los bindings del Worker.');
    const secrets = {};
    if (!settings.result.bindings.some(binding => binding.name === 'DEMO_SESSION_KEY' && binding.type === 'secret_text')) {
      secrets.DEMO_SESSION_KEY = randomBytes(32).toString('base64url');
    }
    if (!settings.result.bindings.some(binding => binding.name === 'DEMO_RADIO_STATE_KEY' && binding.type === 'secret_text')) {
      secrets.DEMO_RADIO_STATE_KEY = randomBytes(32).toString('base64url');
    }
    const sources=JSON.parse(readFileSync(new URL('./demos/private-agenda-sources.json',import.meta.url),'utf8'));
    for(const [slug,source] of Object.entries(sources)){
      if(!source.persistent)continue;
      const binding='MASTER_ADMIN_'+bindingSuffix(slug);
      const installed=settings.result.bindings.some(item=>item.name===binding&&item.type==='secret_text');
      const stored=await storedCredential(slug);
      if(stored&&!installed)throw new Error(`Falta el binding existente de ${slug}; se conserva su credencial en la bóveda.`);
      if(!stored){
        secrets[binding]=randomBytes(32).toString('base64url');
      }
    }
    writeFileSync(process.env.DEMO_SECRETS_FILE, JSON.stringify(secrets), {mode:0o600});
    return;
  }
  if (process.argv[2] !== 'acceso-de-prueba') return;

  const worker = await api(`workers/${workerName}`);
  let hostname = worker.result?.subdomain?.url?.replace(/^https:\/\//, '').replace(/\/$/, '');
  if (!/^cvstudio-demos\.[a-z0-9-]+\.workers\.dev$/.test(hostname ?? '')) {
    const accountSubdomain = await api('subdomain');
    const name = accountSubdomain.result?.subdomain;
    hostname = /^[a-z0-9-]+$/.test(name ?? '') ? `${workerName}.${name}.workers.dev` : null;
  }
  if (!hostname) throw new Error('El acceso de prueba requiere el subdominio workers.dev de la cuenta.');

  const path = `scripts/${workerName}/subdomain`;
  const selected = await api(path);
  if (!selected.result) throw new Error(`No se pudo leer el acceso de prueba (HTTP ${selected.status}).`);
  if (!selected.result.enabled) {
    const enabled = await api(path, { enabled: true, previews_enabled: false });
    if (!enabled.result?.enabled) throw new Error(`No se pudo habilitar workers.dev para la prueba (HTTP ${enabled.status}).`);
  }
  console.log(`Acceso de prueba: https://${hostname}/demos/agenda-de-estudio/`);
}

function validateConfig() {
  if (['publicar','restaurar'].includes(process.env.DEMO_OPERATION) && process.env.DEMO_CONFIRM !== 'true') {
    throw new Error('Seleccioná la confirmación explícita para cambiar la versión de cvstudio-demos.');
  }
  if (process.env.DEMO_OPERATION==='restaurar' && !uuid.test(process.env.DEMO_VERSION??'')) throw new Error('Ingresá el UUID completo de una versión previa.');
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
  if (['verificar-worker', 'acceso-de-prueba', 'preparar-secretos','historial','comprobar-version'].includes(process.argv[2])) {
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
