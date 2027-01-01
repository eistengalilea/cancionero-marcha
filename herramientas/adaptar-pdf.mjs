// Pasa las hojas del cancionero al modelo de PDF con la marca MarCha (el modelo está en js/hoja.js).
//   node adaptar-pdf.mjs --ids amaos,agora --salida /ruta   → ejemplos en otra carpeta
//   node adaptar-pdf.mjs --todos                            → rehace todos los PDF de pdf/acordes y pdf/letras
//   --prueba                                                → calcula las páginas sin escribir nada
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from '../vendor/pdf.min.mjs';
import { pageItems, pdfToChordPro } from '../js/music.js';
import { setup, makePdf } from '../js/hoja.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(ROOT, ...p);
pdfjs.GlobalWorkerOptions.workerSrc = 'file://' + at('vendor/pdf.worker.min.mjs');
await setup(f => fs.readFileSync(at(f)));
const arg = k => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]?.startsWith('--') ? '' : process.argv[i + 1] ?? ''; };

/* ---------- Lectura y proceso ---------- */
export async function read(file) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise;
  const own = (await doc.getMetadata()).info?.Subject;
  if (own?.startsWith('chordpro:')) return own.slice(9);
  const pages = []; for (let i = 1; i <= doc.numPages; i++) pages.push(await pageItems(await doc.getPage(i), pdfjs.OPS));
  return pdfToChordPro(pages);
}
const songs = JSON.parse(fs.readFileSync(at('data/canciones.json'))), ids = arg('ids')?.split(','), out = arg('salida'), test = process.argv.includes('--prueba');
if (!ids && !process.argv.includes('--todos') && !test) { console.log('Indica --ids, --todos o --prueba'); process.exit(1); }
const sum = {}, warn = [], miss = {};
for (const s of songs) {
  if (ids && !ids.includes(s.id)) continue;
  for (const k of s.repo || []) {
    const rel = `pdf/${k === 'chords' ? 'acordes' : 'letras'}/${s.files[k]}`;
    try {
      const r = await makePdf(s, await read(at(rel)));
      sum[`${r.pages} pág., ${r.cols} col., ${r.size} pt`] = (sum[`${r.pages} pág., ${r.cols} col., ${r.size} pt`] || 0) + 1;
      if (r.over > (r.cols > 1 ? 18 : 12)) warn.push(`${rel}: una línea se sale ${r.over.toFixed(0)} pt`);
      r.missing.forEach(c => miss[c] = (miss[c] || 0) + 1);
      if (ids) console.log(s.id, k, r.pages, r.cols, r.size, r.bytes.length);
      if (!test) { const dst = out ? path.join(out, path.basename(rel)) : at(rel); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, r.bytes); }
    } catch (e) { warn.push(`${rel}: ${e.message}`); }
  }
}
console.log(sum); if (Object.keys(miss).length) console.log('Acordes sin diagrama:', miss); if (warn.length) console.log('Sin adaptar:', warn);
