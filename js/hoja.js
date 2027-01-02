// Modelo de hoja con la marca MarCha: la misma composición sirve para el PDF y para el Word.
// Lo usan la página (descargas e impresión) y herramientas/adaptar-pdf.mjs.
import { parseChordPro, chordsIn, display, fingering, guessKey, isChord } from './music.js?v=19';
import { mark } from './brand.js?v=19';

let lib, TTF, AZUL, LILA, VERDE, AMARILLO, GRIS, TINTA;
/** `load(ruta)` devuelve los bytes de un archivo del proyecto. */
export async function setup(load) {
  if (TTF) return;
  const [l] = await Promise.all([import('../vendor/pdf-lib.min.mjs'), import('../vendor/fontkit.min.mjs')]);
  const hex = h => l.rgb(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
  [AZUL, LILA, VERDE, AMARILLO, GRIS, TINTA] = ['#312A4E', '#87689B', '#869830', '#D5A53C', '#F0EFED', '#222222'].map(hex);
  const keys = ['title', 'chord', 'text', 'refrao'], files = await Promise.all(keys.map(f => load(`fonts/hoja/${f}.ttf`)));
  lib = l; TTF = Object.fromEntries(keys.map((k, i) => [k, files[i]]));
}
async function fontsIn(doc) {
  doc.registerFontkit(globalThis.fontkit);
  const F = {}; for (const k in TTF) F[k] = await doc.embedFont(TTF[k], { subset: true });
  return F;
}
const W = 595.28, H = 841.89, LAT = 128, ML = 42, GAP = 24, MB = 46, TOP = H - 138;
const art = Object.fromEntries(['word', 'logo', 'star'].map(k => { const m = mark(k); return [k, { box: /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(m).slice(1).map(Number), d: / d="([^"]+)"/.exec(m)[1] }]; }));
const TXT = { es: ['Cancionero', 'Acordes', 'Tono', 'Cejilla'], pt: ['Cancioneiro', 'Acordes', 'Tom', 'Capo'] };
const namer = n => c => display(c, n || 'solfa').replace('♯', '#').replace('♭', 'b');
const keyOf = blocks => guessKey(blocks.flatMap(b => b.lines.flatMap(l => (l.parts || []).map(q => q.chord).filter(Boolean))));

/** Cambia todos los acordes de un texto ChordPro. */
export const mapChords = (cho, f) => cho.replace(/\[([^\]]+)\]/g, (m, c) => (isChord(c) ? `[${f(c)}]` : m));
/** Deja solo la letra: sin acordes y sin las líneas que solo los llevaban. */
export const onlyLyrics = cho => cho.split('\n').flatMap(l => {
  if (!/\[[^\]]+\]/.test(l)) return [l];
  const x = l.replace(/\[[^\]]+\]/g, '').replace(/ {2,}/g, ' ').trim();
  return /\p{L}/u.test(x) && !/^(intro|instrumental|intrumental|final|solo|ponte|puente|interl[uú]dio)\W*(\(?\d?x?\d?\)?)\W*$/i.test(x) ? [x] : [];
}).join('\n').replace(/\{soc\}\s*\{eoc\}/g, '').replace(/\n{3,}/g, '\n\n');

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
function place(segs, font, F, size, name) {
  const cs = size * .86, out = []; let x = 0, end = -9, prev = ' ';
  for (const s of segs) {
    // Dentro de una palabra solo se corre el acorde, para no partirla.
    if (s.c) { const t = name(s.c), cx = Math.max(x, end + 3); if (/\s$/.test(prev)) x = cx; out.push({ x: cx, t, chord: true }); end = cx + F.chord.widthOfTextAtSize(t, cs); }
    if (s.x) prev = s.x;
    if (s.x) { out.push({ x, t: s.x }); x += font.widthOfTextAtSize(s.x, size); }
  }
  return { out, w: Math.max(x, end) };
}
function rows(blocks, F, size, max, name) {
  const out = []; let broken = 0, n = 0, over = 0;
  blocks.forEach((b, k) => b.lines.forEach((l, i) => {
    const font = b.chorus ? F.refrao : F.text, gap = k && !i ? size * 1.15 : 0;
    if (l.comment) { out.push({ gap, h: size * 1.35, items: [{ x: 0, t: l.comment }], font: F.text, block: k, soft: true }); return; }
    let ws = wrap(l.parts, font, size, max); n++;
    for (let m = max - 12; m > max / 2 && ws.some(w => place(w, font, F, size, name).w > max + 4); m -= 12) ws = wrap(l.parts, font, size, m); if (ws.length > 1) broken++;
    ws.forEach((w, j) => {
      const p = place(w, font, F, size, name); over = Math.max(over, p.w - max); const has = p.out.some(o => o.chord), only = has && !w.some(s => /[\p{L}\d]/u.test(s.x));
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
function layout(blocks, F, width, name) {
  const half = (width - GAP) / 2, avail = TOP - MB;
  for (const pages of [1, 2]) for (const [cols, size, lim] of pages === 1
    ? [[1, 11, 1], [1, 10.5, 1], [1, 10, 1], [2, 10.5, .04], [2, 10, .1], [2, 9.5, .2], [1, 9.5, 1], [2, 9, .25], [1, 9, 1], [2, 8.5, .3]]
    : [[1, 11, 1], [1, 10.5, 1], [1, 10, 1], [2, 10, .3], [2, 9.5, .4], [1, 9, 1], [2, 9, .6], [2, 8.5, 1], [2, 8, 1]]) {
    const r = rows(blocks, F, size, cols === 1 ? width : half, name); if (r.broken > lim) continue;
    const f = balance(r.out, avail, cols); if (f.pages <= pages) return { ...f, cols, size, half, over: r.over };
  }
  throw new Error('no cabe en dos páginas');
}

function draw(pg, k, x, y, w, color) { const a = art[k]; pg.drawSvgPath(a.d, { x, y, scale: w / a.box[0], color, borderWidth: 0 }); return w * a.box[1] / a.box[0]; }
function diagram(pg, F, c, x, y, w, name, fit = 66) {
  const f = fingering(c), t = name(c), size = Math.min(10.5, 10.5 * w / F.chord.widthOfTextAtSize(t, 10.5));
  pg.drawText(t, { x: x + (w - F.chord.widthOfTextAtSize(t, size)) / 2, y: y - 9, size, font: F.chord, color: AZUL });
  if (!f) return;
  const gx = (w - 10) / 5, gy = Math.min(8.6, (fit - 27) / 4), x0 = x + 5, y0 = y - 23, used = f.filter(n => n > 0), base = Math.max(...f) > 4 ? Math.min(...used) : 1;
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
/** Prepara una canción: bloques, acordes y reparto en páginas. */
function plan(F, s, cho, name) {
  const blocks = parseChordPro(cho).filter(b => b.lines.length), used = chordsIn(blocks).filter(isChord), all = used.length > 0;
  return { blocks, used, all, L: layout(blocks, F, W - ML - 26 - (all ? LAT : 16), name) };
}
/** Dibuja una canción en el documento. `o`: notation, key (tono que suena), capo y num (página del cancionero en que empieza). */
function sheetPages(doc, F, s, { blocks, used, all, L }, o, name) {
  const t = TXT[s.lang === 'pt' ? 'pt' : 'es'], width = W - ML - 26 - (all ? LAT : 16), made = [];
  let first = 22; const tw = F.title.widthOfTextAtSize(s.title, first); if (tw > width) first = Math.max(13, first * width / tw);
  for (let p = 0; p < L.pages; p++) {
    const pg = doc.addPage([W, H]), xr = W - LAT; made.push(pg);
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
      const key = o.key || keyOf(blocks);
      if (key) {
        const k = `${t[2]}: ${name(key)}`, kw = F.chord.widthOfTextAtSize(k, 9) + 16, h = 17, q = h / 2;
        pg.drawSvgPath(`M ${q} 0 H ${kw - q} A ${q} ${q} 0 0 1 ${kw - q} ${h} H ${q} A ${q} ${q} 0 0 1 ${q} 0 Z`, { x: px, y: y - 8, color: AMARILLO, borderWidth: 0 });
        pg.drawText(k, { x: px + 8, y: y - 19.8, size: 9, font: F.chord, color: AZUL });
      }
      if (o.capo) pg.drawText(`${t[3]}: ${o.capo}`, { x: px, y: y - 37, size: 9, font: F.text, color: AZUL });
      y -= o.capo ? 54 : 42; const fit = Math.min(66, (y - 118) / Math.ceil(used.length / 2));
      used.forEach((c, i) => diagram(pg, F, c, px + (i % 2) * step, y - Math.floor(i / 2) * fit, cw, name, fit));
      draw(pg, 'logo', xr + (LAT - 44) / 2, 78, 44, AZUL);
    } else draw(pg, 'logo', W - 26 - 44, 78, 44, AZUL);
    if (o.num) pg.drawText(String(o.num + p), { x: ML, y: 24, size: 9, font: F.chord, color: AZUL });
    else if (L.pages > 1) pg.drawText(`${p + 1}/${L.pages}`, { x: ML, y: 24, size: 8, font: F.chord, color: AZUL });
  }
  return made;
}
/** PDF de una canción. */
export async function makePdf(s, cho, o = {}) {
  const doc = await lib.PDFDocument.create(), F = await fontsIn(doc), name = namer(o.notation), P = plan(F, s, cho, name);
  doc.setTitle(s.title); doc.setAuthor(s.artist || 'Cancionero MarCha'); doc.setCreator('Cancionero MarCha'); doc.setSubject('chordpro:' + cho);
  sheetPages(doc, F, s, P, o, name);
  return { bytes: await doc.save(), pages: P.L.pages, cols: P.L.cols, size: P.L.size, over: P.L.over, missing: P.used.filter(c => !fingering(c)) };
}

/* ---------- Mi cancionero: portada, índice y canciones en un solo archivo ---------- */
const ROW = 24, PER = 26, BANDS = ['87689B', 'D37D00', '869830', 'D5A53C'];
const fitText = (x, font, size, max) => { if (font.widthOfTextAtSize(x, size) <= max) return x; while (x && font.widthOfTextAtSize(x + '…', size) > max) x = x.slice(0, -1); return x.trimEnd() + '…'; };
/** Título de la portada: lo más grande posible en cuatro líneas como mucho. */
function coverTitle(F, title, max) {
  for (let size = 46; ; size -= 2) {
    const out = ['']; for (const w of title.split(/\s+/)) { const x = (out.at(-1) + ' ' + w).trim(); if (out.at(-1) && F.title.widthOfTextAtSize(x, size) > max) out.push(w); else out[out.length - 1] = x; }
    if (size <= 16 || (out.length <= 4 && out.every(l => F.title.widthOfTextAtSize(l, size) <= max))) return { size, lines: out.slice(0, 6).map(l => fitText(l, F.title, size, max)) };
  }
}
/** `items`: [{ s, cho, key, capo }]. `o`: title, notation y text { index, mode, count }. Calcula en qué página cae cada canción. */
function bookPlan(F, items, o) {
  const name = namer(o.notation), songs = items.map(i => ({ ...i, P: plan(F, i.s, i.cho, name) })), index = Math.ceil(songs.length / PER);
  let n = 2 + index; for (const i of songs) { i.num = n; n += i.P.L.pages; }
  return { name, songs, index, pages: n - 1 };
}
const toneOf = (i, name) => (i.P.all ? name(i.key || keyOf(i.P.blocks) || '') + (i.capo ? ` (${i.capo})` : '') : '');
export async function makeBook(items, o) {
  const doc = await lib.PDFDocument.create(), F = await fontsIn(doc), B = bookPlan(F, items, o), { name } = B, WHITE = lib.rgb(1, 1, 1);
  doc.setTitle(o.title); doc.setAuthor('MarCha Compostela'); doc.setCreator('Cancionero MarCha');
  // Portada
  const c = doc.addPage([W, H]), yb = H - 520, T = coverTitle(F, o.title, W - 2 * ML);
  c.drawRectangle({ x: 0, y: yb, width: W, height: 520, color: AZUL });
  draw(c, 'word', ML, H - 46, 96, WHITE); draw(c, 'star', W - ML - 150, H - 110, 150, WHITE);
  T.lines.forEach((l, i) => c.drawText(l, { x: ML, y: yb + 52 + (T.lines.length - 1 - i) * T.size * 1.15, size: T.size, font: F.title, color: WHITE }));
  [LILA, lib.rgb(211 / 255, 125 / 255, 0), VERDE, AMARILLO].forEach((color, i) => c.drawRectangle({ x: i * W / 4, y: yb - 12, width: W / 4 + .5, height: 12, color }));
  c.drawText(o.text.mode, { x: ML, y: yb - 66, size: 18, font: F.title, color: AZUL }); c.drawText(o.text.count, { x: ML, y: yb - 90, size: 13, font: F.text, color: LILA });
  draw(c, 'logo', W - ML - 104, 46 + 104 * art.logo.box[1] / art.logo.box[0], 104, AZUL);
  // Índice, con enlace a cada canción
  const links = [];
  for (let p = 0; p < B.index; p++) {
    const pg = doc.addPage([W, H]);
    pg.drawRectangle({ x: 0, y: H - 9, width: W - LAT, height: 9, color: VERDE }); pg.drawRectangle({ x: W - LAT, y: H - 9, width: LAT, height: 9, color: AMARILLO });
    draw(pg, 'word', ML, H - 38, 62, AZUL); draw(pg, 'star', W - 36, H - 36, 14, AZUL);
    pg.drawText(o.text.index, { x: ML, y: H - 92, size: p ? 15 : 22, font: F.title, color: AZUL });
    B.songs.slice(p * PER, (p + 1) * PER).forEach((i, k) => {
      const y = TOP - k * ROW - 15, num = String(i.num), tone = fitText(toneOf(i, name), F.chord, 9.5, 70), xr = W - 36, max = xr - ML - 40 - 76;
      const title = fitText(i.s.title, F.chord, 11, max), x2 = ML + 26 + F.chord.widthOfTextAtSize(title, 11) + 8, left = ML + 26 + max - x2;
      pg.drawText(String(p * PER + k + 1), { x: ML, y, size: 9.5, font: F.text, color: LILA }); pg.drawText(title, { x: ML + 26, y, size: 11, font: F.chord, color: AZUL });
      if (i.s.artist && left > 30) pg.drawText(fitText(i.s.artist, F.text, 9.5, left), { x: x2, y, size: 9.5, font: F.text, color: LILA });
      if (tone) pg.drawText(tone, { x: xr - 36 - F.chord.widthOfTextAtSize(tone, 9.5), y, size: 9.5, font: F.chord, color: LILA });
      pg.drawText(num, { x: xr - F.title.widthOfTextAtSize(num, 11), y, size: 11, font: F.title, color: AZUL });
      pg.drawLine({ start: { x: ML, y: y - 7.5 }, end: { x: xr, y: y - 7.5 }, thickness: .6, color: GRIS });
      links.push([pg, [ML, y - 7, xr, y + 15], i]);
    });
    pg.drawText(String(p + 2), { x: ML, y: 24, size: 9, font: F.chord, color: AZUL });
  }
  for (const i of B.songs) i.page = sheetPages(doc, F, i.s, i.P, { ...o, key: i.key, capo: i.capo, num: i.num }, name)[0];
  for (const [pg, Rect, i] of links) pg.node.addAnnot(doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect, Border: [0, 0, 0], Dest: [i.page.ref, 'XYZ', null, null, null] })));
  return { bytes: await doc.save(), pages: B.pages };
}

/* ---------- Word ---------- */
const tw = pt => Math.round(pt * 20), emu = pt => Math.round(pt * 12700);
const xml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
const FAM = { text: ['Roboto', 0], refrao: ['Roboto', 1], chord: ['Montserrat SemiBold', 0], title: ['Montserrat', 1] };
const run = (t, f, size, color) => `<w:r><w:rPr><w:rFonts w:ascii="${FAM[f][0]}" w:hAnsi="${FAM[f][0]}" w:cs="${FAM[f][0]}" w:eastAsia="${FAM[f][0]}"/>${FAM[f][1] ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${Math.round(size * 2)}"/></w:rPr>${t === '\t' ? '<w:tab/>' : `<w:t xml:space="preserve">${xml(t)}</w:t>`}</w:r>`;
/** Párrafo de altura exacta: así la hoja ocupa en Word lo mismo que en el PDF. */
const para = (body, h, o = {}) => `<w:p><w:pPr>${o.keep ? '<w:keepNext/>' : ''}${o.cho ? '<w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="869830"/></w:pBdr>' : ''}${o.tabs?.length ? `<w:tabs>${o.tabs.map(x => `<w:tab w:val="left" w:pos="${x}"/>`).join('')}</w:tabs>` : ''}<w:spacing w:before="${tw(o.before || 0)}" w:after="0" w:line="${tw(h)}" w:lineRule="${o.rule || 'exact'}"/>${o.ind ? `<w:ind w:left="${tw(o.ind)}"/>` : ''}${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}</w:pPr>${body}</w:p>`;
/** Coloca los trozos con tabuladores en la posición medida. */
function tabbed(items, F, L, r) {
  const tabs = []; let body = '', x = 0;
  for (const i of items) {
    const f = i.chord ? 'chord' : r.font === F.refrao ? 'refrao' : 'text', size = i.chord ? L.size * .86 : L.size;
    if (i.x - x > 1.5) { tabs.push(tw(i.x + 12)); body += run('\t', f, size, '000000'); x = i.x; }
    body += run(i.t, f, size, i.chord || r.soft ? '87689B' : f === 'refrao' ? '312A4E' : '222222');
    x += F[f].widthOfTextAtSize(i.t, size);
  }
  return [body, tabs];
}
const cell = (w, body, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${tw(w)}" w:type="dxa"/>${o.span > 1 ? `<w:gridSpan w:val="${o.span}"/>` : ''}${o.fill ? `<w:tcBorders>${['top', 'left', 'bottom', 'right'].map(b => `<w:${b} w:val="single" w:sz="2" w:space="0" w:color="${o.fill}"/>`).join('')}</w:tcBorders><w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}<w:tcMar><w:left w:w="${tw(o.left ?? 12)}" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar>${o.mid ? '<w:vAlign w:val="center"/>' : ''}</w:tcPr>${body}</w:tc>`;
const line = (h, rule, cells) => `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${tw(h)}" w:hRule="${rule}"/></w:trPr>${cells}</w:tr>`;
const table = (cols, body) => `<w:tbl><w:tblPr><w:tblW w:w="${cols.reduce((a, c) => a + tw(c), 0)}" w:type="dxa"/><w:tblInd w:w="0" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cols.map(c => `<w:gridCol w:w="${tw(c)}"/>`).join('')}</w:tblGrid>${body}</w:tbl>`;

/** Dibuja en un lienzo y devuelve el PNG (solo en el navegador). */
async function png(w, h, paint) {
  const k = 5, c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
  const g = c.getContext('2d'); g.scale(k, k); paint(g);
  return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
}
const markPng = (k, w, color = '#312A4E') => { const a = art[k], z = w / a.box[0]; return png(w, a.box[1] * z, g => { g.scale(z, z); g.fillStyle = color; g.fill(new Path2D(a.d)); }); };
const DW = 50, DH = 45;
const fretPng = f => png(DW, DH, g => {
  const gx = 6.4, gy = 8.6, x0 = 9, y0 = 9, used = f.filter(n => n > 0), base = Math.max(...f) > 4 ? Math.min(...used) : 1;
  g.strokeStyle = g.fillStyle = '#312A4E'; g.lineWidth = .6;
  const ln = (a, b, c, d, t = .6) => { g.lineWidth = t; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
  const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); };
  for (let i = 0; i < 6; i++) ln(x0 + i * gx, y0, x0 + i * gx, y0 + 4 * gy);
  for (let i = 0; i < 5; i++) ln(x0 - .3, y0 + i * gy, x0 + 5 * gx + .3, y0 + i * gy, !i && base === 1 ? 2 : .6);
  if (base > 1) { g.font = '6.5px Roboto, sans-serif'; g.textAlign = 'right'; g.fillText(base, x0 - 3.5, y0 + gy - 1.5); }
  f.forEach((n, i) => {
    const x = x0 + i * gx;
    if (n < 0) { ln(x - 1.7, 2.6, x + 1.7, 6); ln(x - 1.7, 6, x + 1.7, 2.6); }
    else if (!n) { g.lineWidth = .6; dot(x, 4.3, 1.7); g.stroke(); }
    else { dot(x, y0 + (n - base + .5) * gy, 2.9); g.fillStyle = '#D5A53C'; g.fill(); g.lineWidth = .7; g.stroke(); g.fillStyle = '#312A4E'; }
  });
});

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
/** ZIP sin comprimir: es todo lo que necesita un .docx. */
export function zip(files) {
  const enc = new TextEncoder(), out = [], dir = []; let at = 0, dl = 0;
  const head = (sig, n, f) => { const b = new DataView(new ArrayBuffer(n)); b.setUint32(0, sig, true); f(b); return new Uint8Array(b.buffer); };
  for (const [name, data] of files) {
    const n = enc.encode(name), d = typeof data === 'string' ? enc.encode(data) : data; let c = ~0;
    for (const x of d) c = CRC[(c ^ x) & 255] ^ (c >>> 8); c = ~c >>> 0;
    const meta = (b, o) => { b.setUint16(o, 20, true); b.setUint16(o + 2, 0x800, true); b.setUint16(o + 8, 0x21, true); b.setUint32(o + 10, c, true); b.setUint32(o + 14, d.length, true); b.setUint32(o + 18, d.length, true); b.setUint16(o + 22, n.length, true); };
    out.push(head(0x04034b50, 30, b => meta(b, 4)), n, d);
    dir.push(head(0x02014b50, 46, b => { b.setUint16(4, 20, true); meta(b, 6); b.setUint32(42, at, true); }), n);
    at += 30 + n.length + d.length; dl += 46 + n.length;
  }
  return new Blob([...out, ...dir, head(0x06054b50, 22, b => { b.setUint16(8, files.length, true); b.setUint16(10, files.length, true); b.setUint32(12, dl, true); b.setUint32(16, at, true); })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
/** Las fuentes incrustadas van ofuscadas con su clave (ECMA-376, parte 4). */
function odttf(ttf, guid) {
  const key = guid.replace(/-/g, '').match(/../g).map(h => parseInt(h, 16)).reverse(), d = new Uint8Array(ttf.slice(0));
  for (let i = 0; i < 32; i++) d[i] ^= key[i % 16];
  return d;
}

/** Lo común a todo documento de Word: fuentes, imágenes y diagramas que se reutilizan. */
async function wordKit() {
  const F = await fontsIn(await lib.PDFDocument.create());
  const media = [], rels = [];
  const image = async (bytes, w, h, at) => {
    const n = media.push(bytes), id = `rIdI${n}`; rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/i${n}.png"/>`);
    return (at2 = at) => {
      const size = `<wp:extent cx="${emu(w)}" cy="${emu(h)}"/>`, pic = `<wp:docPr id="${++ids}" name="i${ids}" descr=""/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${ids}" name="i${ids}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
      return '<w:r><w:drawing>' + (at2 ? `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="5" behindDoc="0" locked="0" layoutInCell="0" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${emu(at2[0])}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${emu(at2[1])}</wp:posOffset></wp:positionV>${size}<wp:wrapNone/>${pic}</wp:anchor>` : `<wp:inline distT="0" distB="0" distL="0" distR="0">${size}${pic}</wp:inline>`) + '</w:drawing></w:r>';
    };
  };
  let ids = 0;
  const mk = async (k, w, color) => image(await markPng(k, w, color), w, w * art[k].box[1] / art[k].box[0]);
  return { F, media, rels, mk, image, frets: new Map(), word: await mk('word', 62), star: await mk('star', 12), logo: await mk('logo', 44) };
}
const X0 = 28, Y0 = 26, BR = '<w:r><w:br w:type="page"/></w:r>', none = para('', 1);
/** Páginas de una canción. `o.mark`: marcador al que apunta el índice; `o.more`: detrás viene otra canción. */
async function songBody(K, s, { blocks, used, all, L }, o, name) {
  const { F, word, star, logo, frets } = K, t = TXT[s.lang === 'pt' ? 'pt' : 'es'], full = 541, main = full - (all ? LAT : 86), side = full - main;
  for (const c of used) { const f = fingering(c); if (f && !frets.has(c)) frets.set(c, await K.image(await fretPng(f), DW, DH)); }
  const fill = all ? 'F0EFED' : '', two = L.cols === 2, mains = two ? [12 + L.half + 12, main - L.half - 24] : [main], cols = [...mains, side];
  const column = (p, c) => (L.C[p * L.cols + c] || []).map(r => {
    const top = r.y ? r.gap : 0, ch = r.items.filter(i => i.chord), tx = r.items.filter(i => !i.chord);
    if (!ch.length || r.only) { const [b, tabs] = tabbed([...r.items].sort((a, b) => a.x - b.x), F, L, r); return para(b, r.h, { before: top, tabs, cho: r.cho, ind: 12 }); }
    const [a, ta] = tabbed(ch, F, L, r), [b, tb] = tabbed(tx, F, L, r), hc = L.size * 1.02;
    return para(a, hc, { before: top, tabs: ta, cho: r.cho, keep: true, ind: 12 }) + para(b, r.h - hc, { tabs: tb, cho: r.cho, ind: 12 });
  }).join('') || none;
  const key = o.key || keyOf(blocks), sub = [s.artist, s.year].filter(Boolean).join(' · ');
  const big = Math.min(22, 22 * (main - 16) / F.title.widthOfTextAtSize(s.title, 22));
  const lines = Math.ceil(used.length / 2), step = Math.min(66, 560 / (lines || 1)), half = (side - 12) / 2;
  const grid = all ? table([half, half], Array.from({ length: lines }, (_, i) => line(step, 'exact', [0, 1].map(j => { const c = used[i * 2 + j]; return cell(half, c ? para(run(name(c), 'chord', Math.min(10.5, 10.5 * (half - 4) / F.chord.widthOfTextAtSize(name(c), 10.5)), '312A4E'), 13, { jc: 'center' }) + para(frets.has(c) ? frets.get(c)() : '', Math.min(DH, step - 14), { jc: 'center', rule: 'atLeast' }) : none, { left: 0 }); }).join(''))).join('')) + none : none;
  let body = '';
  for (let p = 0; p < L.pages; p++) {
    const pill = all && key ? run(`\u00a0\u00a0${t[2]}: ${name(key)}\u00a0\u00a0`, 'chord', 9, '312A4E').replace('</w:rPr>', '<w:shd w:val="clear" w:color="auto" w:fill="D5A53C"/></w:rPr>') : '';
    body += table(cols,
      line(9, 'exact', cell(main, none, { span: mains.length, fill: '869830' }) + cell(side, none, { fill: 'D5A53C' })) +
      line(36, 'exact', cell(main, para(word(), 14, { rule: 'atLeast' }), { span: mains.length, mid: true }) + cell(side, para(run(t[0] + '  ', 'chord', 7.5, '312A4E') + star(), 14, { rule: 'atLeast', jc: 'center' }), { fill, mid: true, left: 0 })) +
      line(62, 'exact', cell(main, para((o.mark && !p ? `<w:bookmarkStart w:id="${o.mark}" w:name="c${o.mark}"/><w:bookmarkEnd w:id="${o.mark}"/>` : '') + run(s.title, 'title', p ? big * .7 : big, '312A4E'), 28) + (sub && !p ? para(run(sub, 'text', 10, '87689B'), 15) : ''), { span: mains.length }) + cell(side, all ? para(run(t[1], 'title', 12, '312A4E'), 20) + para(pill, 15) + (o.capo ? para(run(`${t[3]}: ${o.capo}`, 'text', 9, '312A4E'), 15, { before: 3 }) : '') : none, { fill })) +
      line(664, 'atLeast', mains.map((w, c) => cell(w, column(p, c), { left: 0 })).join('') + cell(side, grid, { fill, left: 6 })));
    // El logo va anclado a la página, al pie de la franja lateral.
    body += para(logo([X0 + main + (side - 44) / 2, H - 102]) + (p < L.pages - 1 || o.more ? BR : ''), 1);
  }
  return body;
}
/** Empaqueta el .docx. `m`: title, creator, lang y book (con número de página al pie). */
async function pack({ media, rels }, body, m, load) {
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', relx = x => `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${x}</Relationships>`, WM = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  const fonts = [['Roboto', 'Regular', 'roboto'], ['Roboto', 'Bold', 'roboto-bold'], ['Montserrat SemiBold', 'Regular', 'montserrat-semibold'], ['Montserrat', 'Bold', 'montserrat-bold']].map(([f, k, file], i) => ({ f, k, file, id: `rId${i + 1}`, guid: `8B7C1D2${i}-4E5F-4A6B-9C0D-1E2F3A4B5C6${i}` }));
  const ttf = await Promise.all(fonts.map(f => load(`fonts/word/${f.file}.ttf`)));
  const table2 = ['Roboto', 'Montserrat SemiBold', 'Montserrat'].map(n => `<w:font w:name="${n}"><w:charset w:val="00"/><w:family w:val="swiss"/><w:pitch w:val="variable"/>${fonts.filter(f => f.f === n).map(f => `<w:embed${f.k} r:id="${f.id}" w:fontKey="{${f.guid}}"/>`).join('')}</w:font>`).join('');
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/><Override PartName="/word/document.xml" ContentType="${WM}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${WM}styles+xml"/><Override PartName="/word/settings.xml" ContentType="${WM}settings+xml"/><Override PartName="/word/fontTable.xml" ContentType="${WM}fontTable+xml"/>${m.book ? `<Override PartName="/word/footer1.xml" ContentType="${WM}footer+xml"/>` : ''}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ['_rels/.rels', relx(`<Relationship Id="rId1" Type="${R}officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>`)],
    ['docProps/core.xml', `${X}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(m.title)}</dc:title><dc:creator>${xml(m.creator || 'Cancionero MarCha')}</dc:creator></cp:coreProperties>`],
    ['word/_rels/document.xml.rels', relx(`<Relationship Id="rId1" Type="${R}styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}settings" Target="settings.xml"/><Relationship Id="rId3" Type="${R}fontTable" Target="fontTable.xml"/>${m.book ? `<Relationship Id="rId4" Type="${R}footer" Target="footer1.xml"/>` : ''}${rels.join('')}`)],
    ['word/styles.xml', `${X}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Roboto" w:hAnsi="Roboto" w:cs="Roboto" w:eastAsia="Roboto"/><w:sz w:val="22"/><w:lang w:val="${{ pt: 'pt-PT', it: 'it-IT', fr: 'fr-FR' }[m.lang] || 'es-ES'}"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`],
    ['word/settings.xml', `${X}<w:settings ${NS}><w:embedTrueTypeFonts/><w:defaultTabStop w:val="120"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`],
    ['word/fontTable.xml', `${X}<w:fonts ${NS}>${table2}</w:fonts>`],
    ['word/_rels/fontTable.xml.rels', relx(fonts.map(f => `<Relationship Id="${f.id}" Type="${R}font" Target="fonts/${f.file}.odttf"/>`).join(''))],
    ['word/document.xml', `${X}<w:document ${NS} xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body}<w:sectPr>${m.book ? '<w:footerReference w:type="default" r:id="rId4"/>' : ''}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${tw(Y0)}" w:right="${tw(26)}" w:bottom="${tw(22)}" w:left="${tw(X0)}" w:header="0" w:footer="${m.book ? tw(8) : 0}" w:gutter="0"/>${m.book ? '<w:titlePg/>' : ''}</w:sectPr></w:body></w:document>`],
    ...(m.book ? [['word/footer1.xml', `${X}<w:ftr ${NS}>${para(run('#', 'chord', 9, '312A4E').replace(/<w:t [^>]*>#<\/w:t>/, '<w:fldChar w:fldCharType="begin"/><w:instrText xml:space="preserve"> PAGE </w:instrText><w:fldChar w:fldCharType="separate"/><w:t>1</w:t><w:fldChar w:fldCharType="end"/>'), 11, { ind: 12 })}</w:ftr>`]] : []),
    ...media.map((b, i) => [`word/media/i${i + 1}.png`, b]),
    ...fonts.map((f, i) => [`word/fonts/${f.file}.odttf`, odttf(ttf[i], f.guid)]),
  ]);
}
/** Word de una canción, con el mismo modelo y las mismas opciones que el PDF. */
export async function makeDocx(s, cho, o, load) {
  const K = await wordKit(), name = namer(o.notation);
  return pack(K, await songBody(K, s, plan(K.F, s, cho, name), o, name), { title: s.title, creator: s.artist, lang: s.lang }, load);
}
/** «Mi cancionero» en Word: la misma portada, índice y canciones que el PDF. */
export async function makeBookDocx(items, o, load) {
  const K = await wordKit(), { F } = K, B = bookPlan(F, items, o), { name } = B, q = 541 / 4, big = await K.mk('star', 110, '#FFFFFF'), white = await K.mk('word', 96, '#FFFFFF'), logo = await K.mk('logo', 104);
  const T = coverTitle(F, o.title, 541 - 48), under = body => body.replace('<w:tcMar>', '<w:tcBorders><w:bottom w:val="single" w:sz="4" w:space="0" w:color="D9D3DF"/></w:tcBorders><w:tcMar>');
  let body = table([q, q, q, q],
    line(180, 'exact', cell(q * 3, para(white(), 60, { rule: 'atLeast', before: 24, ind: 12 }), { span: 3, fill: '312A4E' }) + cell(q, para(big(), 120, { rule: 'atLeast', before: 24 }), { fill: '312A4E', left: 4 })) +
    line(310, 'exact', cell(541, T.lines.map(l => para(run(l, 'title', T.size, 'FFFFFF'), T.size * 1.15, { ind: 12 })).join('') + para('', 34), { span: 4, fill: '312A4E' }).replace('</w:tcPr>', '<w:vAlign w:val="bottom"/></w:tcPr>')) +
    line(12, 'exact', BANDS.map(f => cell(q, none, { fill: f })).join('')) +
    line(262, 'exact', cell(q * 3, para(run(o.text.mode, 'title', 18, '312A4E'), 24, { before: 34, ind: 12 }) + para(run(o.text.count, 'text', 13, '87689B'), 20, { before: 4, ind: 12 }), { span: 3 }) + cell(q, para(logo(), 110, { rule: 'atLeast' }), {}).replace('</w:tcPr>', '<w:vAlign w:val="bottom"/></w:tcPr>'))) + para(BR, 1);
  const cols = [38, 541 - 38 - 84 - 46, 84, 46], link = (n, x) => `<w:hyperlink w:anchor="c${n}">${x}</w:hyperlink>`;
  for (let p = 0; p < B.index; p++) {
    body += table([541 - LAT, LAT], line(9, 'exact', cell(541 - LAT, none, { fill: '869830' }) + cell(LAT, none, { fill: 'D5A53C' })) +
      line(36, 'exact', cell(541 - LAT, para(K.word(), 14, { rule: 'atLeast' }), { mid: true }) + cell(LAT, para(K.star(), 14, { rule: 'atLeast', jc: 'right' }), { mid: true })) +
      line(50, 'exact', cell(541 - LAT, para(run(o.text.index, 'title', p ? 15 : 22, '312A4E'), 28)) + cell(LAT, none))) + none +
      table(cols, B.songs.slice(p * PER, (p + 1) * PER).map((i, k) => {
        const n = p * PER + k + 1, title = fitText(i.s.title, F.chord, 11, cols[1] - 8), left = cols[1] - 16 - F.chord.widthOfTextAtSize(title, 11), tone = toneOf(i, name);
        const field = run('#', 'title', 11, '312A4E').replace(/<w:t [^>]*>#<\/w:t>/, `<w:fldChar w:fldCharType="begin"/><w:instrText xml:space="preserve"> PAGEREF c${n} \\h </w:instrText><w:fldChar w:fldCharType="separate"/><w:t>${i.num}</w:t><w:fldChar w:fldCharType="end"/>`);
        return line(ROW, 'exact', [cell(cols[0], para(run(String(n), 'text', 9.5, '87689B'), 14), { mid: true }), cell(cols[1], para(link(n, run(title, 'chord', 11, '312A4E') + (i.s.artist && left > 30 ? run('  ' + fitText(i.s.artist, F.text, 9.5, left), 'text', 9.5, '87689B') : '')), 14), { mid: true, left: 0 }), cell(cols[2], para(tone ? run(tone, 'chord', 9.5, '87689B') : '', 14, { jc: 'right' }), { mid: true, left: 0 }), cell(cols[3], para(field, 14, { jc: 'right' }), { mid: true, left: 0 })].map(under).join(''));
      }).join('')) + para(BR, 1);
  }
  for (const [k, i] of B.songs.entries()) body += await songBody(K, i.s, i.P, { ...o, key: i.key, capo: i.capo, mark: k + 1, more: k < B.songs.length - 1 }, name);
  return pack(K, body, { title: o.title, creator: 'MarCha Compostela', lang: o.lang, book: true }, load);
}
