const token = process.env.CLOUDFLARE_API_TOKEN;
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

if (!token || !/^[a-f0-9]{32}$/i.test(accountId ?? '')) {
  console.error('Falta CLOUDFLARE_API_TOKEN o CLOUDFLARE_ACCOUNT_ID no está disponible o tiene formato inválido.');
  process.exit(1);
}

const account = `/accounts/${accountId}`;
const worker = `${account}/workers/scripts/cvstudio-portfolios`;

async function read(path) {
  try {
    const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json().catch(() => null);
    return {
      ok: response.ok && payload?.success === true,
      status: `HTTP ${response.status}`,
      active: payload?.result?.status === 'active',
    };
  } catch {
    return { ok: false, status: 'sin respuesta válida' };
  }
}

let verification = await read(`${account}/tokens/verify`);
if (!verification.ok || !verification.active) {
  verification = await read('/user/tokens/verify');
}

console.log(verification.ok && verification.active
  ? 'Cloudflare confirmó un token activo.'
  : 'La verificación genérica del token no confirmó su estado. Se comprueba el acceso al Worker concreto.');

const checks = [
  ['Configuración del Worker', `${worker}/settings`],
  ['Historial de despliegues', `${worker}/deployments`],
];
const results = await Promise.all(checks.map(([, path]) => read(path)));

for (const [index, [label]] of checks.entries()) {
  const result = results[index];
  console.log(`${label}: ${result.ok ? 'lectura autorizada' : 'lectura no confirmada'} (${result.status}).`);
}

if (!results[0].ok) {
  console.error('No se pudo confirmar acceso a cvstudio-portfolios con los secretos configurados.');
  process.exitCode = 1;
} else {
  console.log('Autenticación operativa para la lectura del Worker. Los permisos de escritura no se probaron.');
}
