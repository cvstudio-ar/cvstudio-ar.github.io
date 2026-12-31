import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./demos/', import.meta.url));
const entries = JSON.parse(await readFile(resolve(root, 'private-agenda-sources.json'), 'utf8'));
const services = Object.entries(entries).filter(([, source]) => source.profile === 'servicios');
const code = new Set(['master.mjs', 'pages.mjs', 'worker.mjs', 'proyecto.json']);
const allowAsset = /^(?:public\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:html|css|mjs|svg|webp|png)|public\/assets\/[a-z0-9-]+\.(?:mp4|webm))$/;
const allowMigration = /^migrations\/\d{4}_[a-z0-9_]+\.sql$/;
const imports = [];

async function get(path, token) {
  const response = await fetch('https://api.github.com' + path, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
    redirect: 'error', signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`GitHub no confirmó la fuente del perfil de servicios (HTTP ${response.status}).`);
  return response.json();
}

for (const [slug, source] of services) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 40 ||
      source.repository !== 'cvstudio-ar/cvstudio-demo-' + slug || !/^[a-f0-9]{40}$/.test(source.commit) ||
      !source.persistent || !process.env.DEMO_APP_TOKEN) throw new Error('La fuente privada de servicios no coincide.');
  const token = process.env.DEMO_APP_TOKEN;
  const prefix = '/repos/' + source.repository;
  const commit = await get(prefix + '/git/commits/' + source.commit, token);
  if (commit.sha !== source.commit || !/^[a-f0-9]{40}$/.test(commit.tree?.sha)) throw new Error('El commit privado no coincide.');
  const tree = await get(prefix + '/git/trees/' + commit.tree.sha + '?recursive=1', token);
  if (tree.truncated || !Array.isArray(tree.tree)) throw new Error('El árbol privado está incompleto.');
  const files = tree.tree.filter(({path}) => code.has(path) || path === 'demo.json' || allowAsset.test(path) || allowMigration.test(path));
  // Only the approved menu photos have their own media allowance.
  const menuMedia = new Map([
    ['public/ensalada-rusa-argentina-01.webp', '9b4d7e650182f6bf631cd0b038aecceae231f140'],
    ['public/ensalada-rusa-argentina-02.webp', '2a6f8b8ceda38ee121e3880ee13760a2b449e9bf'],
    ['public/ensalada-rusa-argentina-03.webp', '87ebd02df3d7da1e372e6f495818cd9f2901d34c'],
    ['public/produccion-menu-corporativo.webp', 'c053b438d3c756146941526320e3e780c460bd1b'],
    ['public/produccion-ceviche.webp', '7e9e0e999a05a78f2df8a9dffa3ae6f10672c39d'],
    ['public/postre-borrador-01.webp', 'df932da7f5c3eae950d58a5c2986b00a5355a75e'],
    ['public/postre-borrador-02.webp', '5efe328fb780c6a0a14df1ca86c4dd07cefc7d6c'],
    ['public/arroz-con-pollo.webp', '8c0cc361b018dc4adfdbdbb69f7cd2718550f507'],
    ['public/ensalada-fresca-con-aguacate.webp', '917d9ee4833b08ad943442dd123c7b109582a97c'],
    ['public/lomo-saltado-tradicional.webp', 'b823dc00115b43e339f47a95cca0167b45b3e0b7'],
    ['public/causa-pollo-atun-mejorada.webp', '78e965277e8d0befc53f4436f6d39fb7619b1b63'],
    ['public/carapulcra-mejorada.webp', 'd69e18ac78f32fdf2936427b5f0dd9931a45373f']
  ]);
  const isMenuMedia = f => slug === 'the-culinary-house' && menuMedia.get(f.path) === f.sha;
  if (files.length > 80 || files.reduce((sum, f) => sum + (isMenuMedia(f) ? 0 : f.size), 0) > 8_000_000 ||
      files.some(f => f.type !== 'blob' || f.mode !== '100644' || !/^[a-f0-9]{40}$/.test(f.sha) || f.size > (slug === 'casa-arcoiris' && /^public\/assets\/hero-casa(?:-movil)?-v\d+\.(?:mp4|webm)$/.test(f.path) ? 1_800_000 : 1_000_000))) {
    throw new Error('Los archivos de la demo superan el alcance del perfil.');
  }
  const names = new Set(files.map(f => f.path));
  if (![...code, 'demo.json', 'public/admin/index.html', 'public/content.mjs', 'public/site.css'].every(path => names.has(path))) {
    throw new Error('La fuente de servicios está incompleta.');
  }
  for (const chunk of Array.from({length: Math.ceil(files.length / 8)}, (_, i) => files.slice(i * 8, i * 8 + 8))) {
    await Promise.all(chunk.map(async file => {
      const blob = await get(prefix + '/git/blobs/' + file.sha, token);
      const bytes = Buffer.from(blob.content, 'base64');
      if (blob.sha !== file.sha || blob.encoding !== 'base64' || bytes.length !== file.size) throw new Error('El blob privado no coincide.');
      if (file.path === 'demo.json') {
        const descriptor = JSON.parse(bytes.toString());
        if (descriptor.slug !== slug || descriptor.title !== source.name || descriptor.profile !== 'servicios') throw new Error('El descriptor de servicios no coincide.');
        return;
      }
      const destination = resolve(root, 'private-services', slug, file.path);
      await mkdir(dirname(destination), {recursive:true});
      await writeFile(destination, bytes);
      if (allowAsset.test(file.path)) {
        const publicFile = resolve(root, 'public', slug, file.path.slice(7));
        await mkdir(dirname(publicFile), {recursive:true});
        await writeFile(publicFile, bytes);
      }
    }));
  }
  imports.push(slug);
  console.log(`Fuente de servicios verificada: ${slug}.`);
}

await writeFile(resolve(root, 'private-services.generated.mjs'),
  imports.map((slug, i) => `import { createMasterProfile as profile${i} } from './private-services/${slug}/master.mjs';`).join('\n')
    + '\nexport default {' + imports.map((slug,i) => `${JSON.stringify(slug)}:profile${i}`).join(',') + '};\n');
