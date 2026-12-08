const fs = require('node:fs');
const path = require('node:path');
const { resolveIdentity, brandText } = require('../js/brand-identity.js');

const ownedPages = [
  'index.html',
  'otros-servicios/index.html',
  'centro-operaciones-prueba/index.html',
  'admin/index.html',
];

const brandedMeta = new Set([
  'author', 'description', 'og:title', 'og:description', 'og:site_name', 'og:image:alt',
  'twitter:title', 'twitter:description', 'twitter:image:alt',
]);

function rewriteMetadata(html, identity = resolveIdentity()) {
  function updateSchema(value) {
    if (Array.isArray(value)) return value.map(updateSchema);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [
      key,
      typeof item === 'string' && ['name', 'description'].includes(key) ? brandText(item, identity) : updateSchema(item),
    ]));
  }

  return html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => head
    .replace(/(<title>)([\s\S]*?)(<\/title>)/i, (_, start, title, end) => start + brandText(title, identity) + end)
    .replace(/<meta\b[^>]+>/gi, meta => {
      const name = meta.match(/\b(?:name|property)=["']([^"']+)["']/i)?.[1];
      if (!brandedMeta.has(name)) return meta;
      return meta.replace(/(\bcontent=)(["'])(.*?)\2/i, (_, attr, quote, content) => attr + quote + brandText(content, identity) + quote);
    })
    .replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/gi,
      (_, start, json, end) => start + JSON.stringify(updateSchema(JSON.parse(json))) + end));
}

if (require.main === module) {
  if (!process.argv[2]) throw new Error('Indicá el directorio de compilación del sitio.');
  const output = path.resolve(process.argv[2]);
  for (const page of ownedPages) {
    const target = path.join(output, page);
    fs.writeFileSync(target, rewriteMetadata(fs.readFileSync(target, 'utf8')));
  }
}

module.exports = { rewriteMetadata };
