export async function inpiDocumentText(file) {
  if (!file || file.size === 0 || file.size > 10 * 1024 * 1024) {
    throw new Error('Elegí un archivo HTML, TXT o PDF de hasta 10 MB.');
  }
  if (/\.(?:txt|html?)$/i.test(file.name)) {
    if (/\.html?$/i.test(file.name) && file.size > 2000000) throw new Error('El archivo HTML supera el límite de 2 MB.');
    const bytes = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
    catch { return new TextDecoder('windows-1252').decode(bytes); }
  }
  if (!/\.pdf$/i.test(file.name)) throw new Error('El archivo debe ser HTML, TXT o PDF.');
  const data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.slice(0, 5)) !== '%PDF-') throw new Error('El archivo no tiene una cabecera PDF válida.');
  const lib = await import('./vendor/pdfjs-6.5.438/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs-6.5.438/pdf.worker.min.mjs', import.meta.url).href;
  const task = lib.getDocument({data, isEvalSupported:false, useSystemFonts:false, useWasm:false, disableFontFace:true});
  try {
    const doc = await task.promise;
    if (doc.numPages > 40) throw new Error('El PDF debe tener como máximo 40 páginas.');
    const lines = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      let line = '', y = null, right = null;
      for (const item of content.items) {
        if (typeof item.str !== 'string') continue;
        const [, , , , x, itemY] = item.transform;
        if (y !== null && Math.abs(y - itemY) > 3) {
          if (line.trim()) lines.push(line);
          line = '';
          right = null;
        }
        if (line && item.str && right !== null && x - right > 14) line += '\t';
        line += item.str;
        y = itemY;
        right = x + item.width;
        if (item.hasEOL) {
          if (line.trim()) lines.push(line);
          line = '';
          y = right = null;
        }
      }
      if (line.trim()) lines.push(line);
      lines.push('');
    }
    const result = lines.join('\n').trim();
    if (!result) throw new Error('Este PDF no contiene texto seleccionable. Pegá el texto del portal o importá una versión con OCR.');
    return result;
  } finally {
    await task.destroy();
  }
}
