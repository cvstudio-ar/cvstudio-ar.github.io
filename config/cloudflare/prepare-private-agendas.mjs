import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const directory = fileURLToPath(new URL('./demos/', import.meta.url));
const sources = JSON.parse(await readFile(resolve(directory, 'private-agenda-sources.json'), 'utf8'));
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const shaPattern = /^[a-f0-9]{40}$/;
const fixedSlug = 'master-qa';

for (const [slug, source] of Object.entries(sources)) {
  if (!slugPattern.test(slug) || slug.length > 40 || source.repository !== `cvstudio-ar/cvstudio-demo-${slug}` ||
      !shaPattern.test(source.commit) || typeof source.name !== 'string' || !source.name.trim() ||
      source.name.length > 100 || (source.persistent !== undefined && source.persistent !== true) ||
      (source.profile !== undefined && (source.profile !== 'servicios' || !source.persistent || slug === fixedSlug))) {
    throw new Error(`Origen privado inválido para ${slug}.`);
  }
}
const appSources = Object.entries(sources).filter(([slug]) => slug !== fixedSlug);
if (process.argv[2] === 'list') {
  if (!process.env.GITHUB_OUTPUT) throw new Error('Falta el destino de salidas del workflow.');
  await appendFile(process.env.GITHUB_OUTPUT,
    `piloto=${Object.hasOwn(sources, fixedSlug)}\nsha_piloto=${sources[fixedSlug]?.commit ?? ''}\nrepos=${appSources.map(([,s])=>s.repository.split('/')[1]).join(',')}\n`);
} else {
  const registry = JSON.parse(await readFile(resolve(directory, 'registry.json'), 'utf8'));
  const demos = {};
  for (const [slug, source] of Object.entries(sources)) {
    if (Object.hasOwn(registry, slug)) throw new Error(`El slug privado ${slug} ya está reservado.`);
    if (source.profile) continue;
    let raw;
    if (slug === fixedSlug) {
      if (!process.env.DEMO_PILOT_DIR) throw new Error('Falta el checkout privado del piloto.');
      raw = await readFile(resolve(process.env.DEMO_PILOT_DIR, 'demo.json'), 'utf8');
    } else {
      const token = process.env.DEMO_APP_TOKEN;
      if (!token) throw new Error(`Falta el acceso de lectura al repositorio ${source.repository}.`);
      const response = await fetch(`https://api.github.com/repos/${source.repository}/contents/demo.json?ref=${source.commit}`, {
        headers: {Authorization:`Bearer ${token}`, Accept:'application/vnd.github.raw+json'},
        redirect: 'error', signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`GitHub no entregó la fuente de ${slug} (HTTP ${response.status}).`);
      raw = await response.text();
    }
    if (Buffer.byteLength(raw) > 4096) throw new Error(`El descriptor de ${slug} excede 4 KiB.`);
    const demo = JSON.parse(raw);
    const label = value => typeof value === 'string' && value.trim() && value.length <= 100;
    if (demo.slug !== slug || !label(demo.title) || demo.title !== source.name || !Array.isArray(demo.slots) || demo.slots.length < 1 ||
        demo.slots.length > 8 || !demo.slots.every(label) || Object.keys(demo).some(key=>!['slug','title','slots'].includes(key))) {
      throw new Error(`Descriptor de agenda inválido para ${slug}.`);
    }
    demos[slug] = {title:demo.title, slots:demo.slots, ...(source.persistent?{persistent:true}:{})};
  }
  await writeFile(resolve(directory, 'private-agendas.generated.json'), JSON.stringify(demos, null, 2)+'\n');
  console.log(`Fuentes de agendas privadas verificadas: ${Object.keys(demos).length}.`);
}
