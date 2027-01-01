// Pasa las hojas del cancionero al modelo de PDF con la marca MarCha.
//   node adaptar-pdf.mjs --ids amaos,agora --salida /ruta   → ejemplos en otra carpeta
//   node adaptar-pdf.mjs --todos                            → rehace todos los PDF de pdf/acordes y pdf/letras
//   --prueba                                                → calcula las páginas sin escribir nada
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import * as pdfjs from '../vendor/pdf.min.mjs';
import { pageItems, pdfToChordPro, parseChordPro, chordsIn, display, fingering as basic, guessKey, isChord, parseChord } from '../js/music.js';
import { mark } from '../js/brand.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(ROOT, ...p);
pdfjs.GlobalWorkerOptions.workerSrc = 'file://' + at('vendor/pdf.worker.min.mjs');
const arg = k => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]?.startsWith('--') ? '' : process.argv[i + 1] ?? ''; };

// Posiciones de los acordes que la página todavía no dibuja (x = cuerda apagada).
const EXTRA = { G6: '320000', Em6: '022020', A6: 'x02222', D6: 'xx0202', C6: 'x32210', F6: 'xx3231', Gm6: '3x233x', Bb6: 'x13333', Daug: 'xx0332', Caug: 'x32110', A9: 'x02423' };
const SHAPE = { dim: [0, 1, 2, 1], dim7: [0, 1, -1, 1], 9: [0, -1, 0, 0, 0], m9: [0, -2, 0, 0, 0] };
function fingering(c) {
  const f = basic(c); if (f) return f;
  if (EXTRA[c]) return [...EXTRA[c]].map(n => n === 'x' ? -1 : +n);
  const p = parseChord(c), sh = p && SHAPE[p.quality.replace('mdim', 'dim')]; if (!sh) return null;
  let b = ({ C: 3, D: 5, E: 7, F: 8, G: 10, A: 0, B: 2 }[p.root[0]] + (p.root[1] === '#' ? 1 : p.root[1] === 'b' ? -1 : 0) + 12) % 12;
  if (b + Math.min(...sh) < 1) b += 12;
  return [-1, ...sh.map(n => b + n), ...(sh.length < 5 ? [-1] : [])];
}

/* ---------- Modelo ---------- */
const hex = h => rgb(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
const AZUL = hex('#312A4E'), LILA = hex('#87689B'), VERDE = hex('#869830'), AMARILLO = hex('#D5A53C'), GRIS = hex('#F0EFED'), TINTA = hex('#222222'), BLANCO = rgb(1, 1, 1);
const W = 595.28, H = 841.89, LAT = 128, ML = 42, GAP = 24, MB = 46, TOP = H - 138;
const art = Object.fromEntries(['word', 'logo', 'star'].map(k => { const m = mark(k); return [k, { box: /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(m).slice(1).map(Number), d: / d="([^"]+)"/.exec(m)[1] }]; }));
const TXT = { es: ['Cancionero', 'Acordes', 'Tono'], pt: ['Cancioneiro', 'Acordes', 'Tom'] };
const TTF = Object.fromEntries(['title', 'chord', 'text', 'refrao'].map(f => [f, fs.readFileSync(at('herramientas/fuentes', f + '.ttf'))]));
const name = c => display(c, 'solfa').replace('♯', '#').replace('♭', 'b');

/** Corta una línea por palabras; cada trozo conserva su acorde. */
function wrap(parts, font, size, max) {
  const words = []; let open = false;
  for (const p of parts) (p.text.match(/\s*\S+\s*|\s+/g) || ['']).forEach((x, i) => {
    const g = { c: i ? '' : p.chord || '', x };
    if (open) words.at(-1).push(g); else words.push([g]);
    open = !/\s$/.test(x);
  });
  const out = [[]]; let w = 0;
  for (const g of words) {
    const gw = font.widthOfTextAtSize(g.map(s => s.x).join('').trimEnd(), size), full = font.widthOfTextAtSize(g.map(s => s.x).join(''), size);
    if (out.at(-1).length && w + gw > max) { out.push([]); w = 0; }
    out.at(-1).push(...g); w += full;
  }
  return out;
}
/** Coloca los acordes de una línea y abre hueco en la letra solo si dos chocan. */
function place(segs, font, F, size) {
  const cs = size * .86, out = []; let x = 0, end = -9, prev = ' ';
  for (const s of segs) {
    // Dentro de una palabra solo se corre el acorde, para no partirla.
    if (s.c) { const t = name(s.c), cx = Math.max(x, end + 3); if (/\s$/.test(prev)) x = cx; out.push({ x: cx, t, chord: true }); end = cx + F.chord.widthOfTextAtSize(t, cs); }
    if (s.x) prev = s.x;
    if (s.x) { out.push({ x, t: s.x }); x += font.widthOfTextAtSize(s.x, size); }
  }
  return { out, w: Math.max(x, end) };
}
function rows(blocks, F, size, max) {
  const out = []; let broken = 0, n = 0, over = 0;
  blocks.forEach((b, k) => b.lines.forEach((l, i) => {
    const font = b.chorus ? F.refrao : F.text, gap = k && !i ? size * 1.15 : 0;
    if (l.comment) { out.push({ gap, h: size * 1.35, items: [{ x: 0, t: l.comment }], font: F.text, block: k, soft: true }); return; }
    let ws = wrap(l.parts, font, size, max); n++;
    for (let m = max - 12; m > max / 2 && ws.some(w => place(w, font, F, size).w > max + 4); m -= 12) ws = wrap(l.parts, font, size, m); if (ws.length > 1) broken++;
    ws.forEach((w, j) => {
      const p = place(w, font, F, size); over = Math.max(over, p.w - max); const has = p.out.some(o => o.chord), only = has && !w.some(s => /[\p{L}\d]/u.test(s.x));
      out.push({ gap: j ? 0 : gap, h: size * (has && !only ? 2.28 : 1.33), items: p.out, font, only, block: k, cho: b.chorus });
    });
  }));
  return { out, over, broken: n ? broken / n : 0 };
}
/** Reparte las filas en columnas sin partir una estrofa si cabe entera en la siguiente. */
function flow(list, avail, cols, tail) {
  const C = [[]]; let y = 0;
  const left = b => list.filter(r => r.block === b).reduce((s, r) => s + r.h + r.gap, 0);
  for (let i = 0; i < list.length; i++) {
    const r = list[i], start = !i || list[i - 1].block !== r.block, h = r.h + (y ? r.gap : 0), blk = start ? left(r.block) : 0;
    if (y && (y + h > avail || (start && y + blk > avail && blk <= avail))) { C.push([]); y = 0; }
    C.at(-1).push({ ...r, y: y + (y ? r.gap : 0) }); y += r.h + (y ? r.gap : 0);
  }
  return { C, pages: Math.ceil(C.length / cols) };
}
function balance(list, avail, cols) {
  // Con dos columnas, la altura menor que siga cabiendo en las mismas páginas: quedan parejas.
  let best = flow(list, avail, cols); if (cols === 1 || best.pages > 1) return best;
  for (let a = avail - 10; a > 80; a -= 10) { const f = flow(list, a, cols); if (f.pages > 1 || f.C.length > cols) break; best = f; }
  return best;
}
function layout(blocks, F, width) {
  const half = (width - GAP) / 2, avail = TOP - MB;
  for (const pages of [1, 2]) for (const [cols, size, lim] of pages === 1
    ? [[1, 11, 1], [1, 10.5, 1], [1, 10, 1], [2, 10.5, .04], [2, 10, .1], [2, 9.5, .2], [1, 9.5, 1], [2, 9, .25], [1, 9, 1], [2, 8.5, .3]]
    : [[1, 11, 1], [1, 10.5, 1], [1, 10, 1], [2, 10, .3], [2, 9.5, .4], [1, 9, 1], [2, 9, .6], [2, 8.5, 1], [2, 8, 1]]) {
    const r = rows(blocks, F, size, cols === 1 ? width : half); if (r.broken > lim) continue;
    const f = balance(r.out, avail, cols); if (f.pages <= pages) return { ...f, cols, size, half, over: r.over };
  }
  throw new Error('no cabe en dos páginas');
}

function draw(pg, k, x, y, w, color) { const a = art[k]; pg.drawSvgPath(a.d, { x, y, scale: w / a.box[0], color, borderWidth: 0 }); return w * a.box[1] / a.box[0]; }
function diagram(pg, F, c, x, y, w) {
  const f = fingering(c), t = name(c), size = Math.min(10.5, 10.5 * w / F.chord.widthOfTextAtSize(t, 10.5));
  pg.drawText(t, { x: x + (w - F.chord.widthOfTextAtSize(t, size)) / 2, y: y - 9, size, font: F.chord, color: AZUL });
  if (!f) return;
  const gx = (w - 10) / 5, gy = 8.6, x0 = x + 5, y0 = y - 23, used = f.filter(n => n > 0), base = Math.max(...f) > 4 ? Math.min(...used) : 1;
  const ln = (a, b, cx, d, t = .6) => pg.drawLine({ start: { x: a, y: b }, end: { x: cx, y: d }, thickness: t, color: AZUL });
  for (let i = 0; i < 6; i++) ln(x0 + i * gx, y0, x0 + i * gx, y0 - 4 * gy);
  for (let i = 0; i < 5; i++) ln(x0 - .3, y0 - i * gy, x0 + 5 * gx + .3, y0 - i * gy, !i && base === 1 ? 2 : .6);
  if (base > 1) pg.drawText(String(base), { x: x0 - 8, y: y0 - gy + 1.5, size: 6.5, font: F.text, color: AZUL });
  f.forEach((n, i) => {
    const cx = x0 + i * gx;
    if (n < 0) { ln(cx - 1.7, y0 + 3, cx + 1.7, y0 + 6.4); ln(cx - 1.7, y0 + 6.4, cx + 1.7, y0 + 3); }
    else if (!n) pg.drawCircle({ x: cx, y: y0 + 4.7, size: 1.7, borderColor: AZUL, borderWidth: .6 });
    else pg.drawCircle({ x: cx, y: y0 - (n - base + .5) * gy, size: 2.9, color: AMARILLO, borderColor: AZUL, borderWidth: .7 });
  });
}
export async function make(s, cho) {
  const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
  const F = {}; for (const k in TTF) F[k] = await doc.embedFont(TTF[k], { subset: true });
  const blocks = parseChordPro(cho).filter(b => b.lines.length), used = chordsIn(blocks).filter(isChord), all = used.length > 0;
  const t = TXT[s.lang === 'pt' ? 'pt' : 'es'], width = W - ML - 26 - (all ? LAT : 16);
  const L = layout(blocks, F, width);
  doc.setTitle(s.title); doc.setAuthor(s.artist || 'Cancionero MarCha'); doc.setCreator('Cancionero MarCha'); doc.setSubject('chordpro:' + cho);
  let first = 22; const tw = F.title.widthOfTextAtSize(s.title, first); if (tw > width) first = Math.max(13, first * width / tw);
  for (let p = 0; p < L.pages; p++) {
    const pg = doc.addPage([W, H]), xr = W - LAT;
    if (all) pg.drawRectangle({ x: xr, y: 0, width: LAT, height: H, color: GRIS });
    // Franja de color arriba: verde sobre la letra y amarilla sobre los acordes.
    pg.drawRectangle({ x: 0, y: H - 9, width: W - (all ? LAT : 86), height: 9, color: VERDE });
    pg.drawRectangle({ x: W - (all ? LAT : 86), y: H - 9, width: all ? LAT : 86, height: 9, color: AMARILLO });
    draw(pg, 'word', ML, H - 38, 62, AZUL);
    const hs = 7.5, hw = F.chord.widthOfTextAtSize(t[0], hs); draw(pg, 'star', W - 36, H - 36, 14, AZUL); pg.drawText(t[0], { x: W - 42 - hw, y: H - 46, size: hs, font: F.chord, color: AZUL });
    pg.drawText(s.title, { x: ML, y: H - 92, size: p ? first * .7 : first, font: F.title, color: AZUL });
    if (!p) { const sub = [s.artist, s.year].filter(Boolean).join(' · '); if (sub) pg.drawText(sub, { x: ML, y: H - 109, size: 10, font: F.text, color: LILA }); }
    // El estribillo lleva una barra verde a la izquierda.
    for (let c = 0; c < L.cols; c++) {
      const bars = {}; for (const r of L.C[p * L.cols + c] || []) if (r.cho) { const b = bars[r.block] ??= { a: r.y, z: 0 }; b.z = r.y + r.h; }
      for (const b of Object.values(bars)) pg.drawRectangle({ x: ML + c * (L.half + GAP) - 11, y: TOP - b.z, width: 3.5, height: b.z - b.a, color: VERDE });
    }
    for (let c = 0; c < L.cols; c++) for (const r of L.C[p * L.cols + c] || []) {
      const x = ML + c * (L.half + GAP), y = TOP - r.y - r.h + L.size * .3;
      for (const i of r.items) {
        if (i.chord) pg.drawText(i.t, { x: x + i.x, y: r.only ? y : y + L.size * 1.02, size: L.size * .86, font: F.chord, color: LILA });
        else if (i.t.trim()) pg.drawText(i.t, { x: x + i.x, y, size: L.size, font: r.font, color: r.soft ? LILA : r.font === F.refrao ? AZUL : TINTA });
      }
    }
    if (all) {
      const px = xr + 16, cw = 42, step = 54; let y = H - 84;
      pg.drawText(t[1], { x: px, y, size: 12, font: F.title, color: AZUL });
      const key = guessKey(blocks.flatMap(b => b.lines.flatMap(l => (l.parts || []).map(q => q.chord).filter(Boolean))));
      if (key) {
        const k = `${t[2]}: ${name(key)}`, kw = F.chord.widthOfTextAtSize(k, 9) + 16, h = 17, q = h / 2;
        pg.drawSvgPath(`M ${q} 0 H ${kw - q} A ${q} ${q} 0 0 1 ${kw - q} ${h} H ${q} A ${q} ${q} 0 0 1 ${q} 0 Z`, { x: px, y: y - 8, color: AMARILLO, borderWidth: 0 });
        pg.drawText(k, { x: px + 8, y: y - 19.8, size: 9, font: F.chord, color: AZUL });
      }
      y -= 42; const fit = Math.min(66, (y - 118) / Math.ceil(used.length / 2));
      used.forEach((c, i) => diagram(pg, F, c, px + (i % 2) * step, y - Math.floor(i / 2) * fit, cw));
      draw(pg, 'logo', xr + (LAT - 44) / 2, 78, 44, AZUL);
    } else draw(pg, 'logo', W - 26 - 44, 78, 44, AZUL);
    if (L.pages > 1) pg.drawText(`${p + 1}/${L.pages}`, { x: ML, y: 24, size: 8, font: F.chord, color: AZUL });
  }
  return { bytes: await doc.save(), pages: L.pages, cols: L.cols, size: L.size, over: L.over, missing: used.filter(c => !fingering(c)) };
}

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
      const r = await make(s, await read(at(rel)));
      sum[`${r.pages} pág., ${r.cols} col., ${r.size} pt`] = (sum[`${r.pages} pág., ${r.cols} col., ${r.size} pt`] || 0) + 1;
      if (r.over > (r.cols > 1 ? GAP - 6 : 12)) warn.push(`${rel}: una línea se sale ${r.over.toFixed(0)} pt`);
      r.missing.forEach(c => miss[c] = (miss[c] || 0) + 1);
      if (ids) console.log(s.id, k, r.pages, r.cols, r.size, r.bytes.length);
      if (!test) { const dst = out ? path.join(out, path.basename(rel)) : at(rel); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, r.bytes); }
    } catch (e) { warn.push(`${rel}: ${e.message}`); }
  }
}
console.log(sum); if (Object.keys(miss).length) console.log('Acordes sin diagrama:', miss); if (warn.length) console.log('Sin adaptar:', warn);
