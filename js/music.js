// Lógica musical: acordes, transposición, notación, formato ChordPro y lectura de hojas PDF.
const SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const SOLFA = { C:'Do', D:'Re', E:'Mi', F:'Fa', G:'Sol', A:'La', B:'Si' };
const CHORD = /^([A-G])([#b♯♭]?)((?:maj|min|dim|aug|sus|add|m|M|º|°|\+|-|\d|[#b](?=\d)|\([#b]?\d+\))*)(?:\/([A-G])([#b♯♭]?))?$/;

const norm = (l, a) => l + (a || '').replace('♯', '#').replace('♭', 'b');
const pc = n => (({ C:0, D:2, E:4, F:5, G:7, A:9, B:11 })[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? 11 : 0)) % 12;

export function parseChord(s) {
  const m = CHORD.exec(s);
  return m && { root: norm(m[1], m[2]), quality: m[3], bass: m[4] ? norm(m[4], m[5]) : '' };
}
export const isChord = s => CHORD.test(s);

/** accidental: 'auto' conserva la grafía original si no se transporta; '#' o 'b' la fuerzan. */
export function transpose(chord, steps, accidental = 'auto') {
  const c = parseChord(chord);
  if (!c) return chord;
  const n = note => {
    if (accidental === 'auto' && steps % 12 === 0) return note;
    const flats = accidental === 'b' || (accidental === 'auto' && note[1] === 'b');
    return (flats ? FLAT : SHARP)[(((pc(note) + steps) % 12) + 12) % 12];
  };
  return n(c.root) + c.quality + (c.bass ? '/' + n(c.bass) : '');
}

/** notation: 'alpha' (C, D, E) o 'solfa' (Do, Re, Mi). */
export function display(chord, notation) {
  const c = parseChord(chord);
  if (!c) return chord;
  const n = x => (notation === 'solfa' ? SOLFA[x[0]] : x[0]) + (x[1] || '').replace('#', '♯').replace('b', '♭');
  return n(c.root) + c.quality + (c.bass ? '/' + n(c.bass) : '');
}

/* ---------- ChordPro ---------- */
const COMMENT = /^\{(?:c|comment):\s*(.*)\}$/i;

export function parseChordPro(text) {
  const blocks = [];
  let cur = null, chorus = false;
  const open = () => (cur ||= (blocks.push({ chorus, lines: [] }), blocks.at(-1)));
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd(), t = line.trim();
    if (!t) { cur = null; continue; }
    if (/^\{(soc|start_of_chorus)\b.*\}$/i.test(t)) { cur = null; chorus = true; continue; }
    if (/^\{(eoc|end_of_chorus)\}$/i.test(t)) { cur = null; chorus = false; continue; }
    const c = COMMENT.exec(t);
    if (c) { open().lines.push({ comment: c[1] }); continue; }
    if (/^\{.*\}$/.test(t)) continue;
    const parts = [];
    let last = 0, chord = null;
    for (const m of line.matchAll(/\[([^\]]+)\]/g)) {
      if (m.index > last || chord !== null) parts.push({ chord, text: line.slice(last, m.index) });
      chord = m[1]; last = m.index + m[0].length;
    }
    parts.push({ chord, text: line.slice(last) });
    open().lines.push({ parts });
  }
  return blocks;
}

export function chordsIn(blocks) {
  const out = [];
  for (const b of blocks) for (const l of b.lines) for (const p of l.parts || [])
    if (p.chord && isChord(p.chord) && !out.includes(p.chord)) out.push(p.chord);
  return out;
}

/* ---------- PDF: trozos de texto con posición -> líneas -> ChordPro ---------- */
const DECOR = /^(?:\(?\+\d\)?|\(?\d+\s*[xX]\)?|\(?[xX]\s*\d+\)?|\(?bis\)?|[-–—|\/().,:…´`]+|intro:?|instrumental:?|final:?|solo:?|ponte:?|interl[úu]dio:?)$/i;
const strip = t => t.replace(/^[([]+(?=[A-G])/, '').replace(/[)\],.;:]+$/, m => (m.includes(')') && t.includes('(') && isChord(t) ? m : ''));

// Anchura aproximada de cada letra: pdf.js solo da la del trozo entero y, sin esto, en líneas
// largas los acordes se irían a la sílaba de al lado.
const charWidth = c => /[ilj.,;:'!|’íìI]/.test(c) ? .24 : /[\s()\[\]\-ftr]/.test(c) ? .31 : /[mwMW]/.test(c) ? .83 : /\p{Lu}/u.test(c) ? .62 : .51;

/** items: [texto, x, y, ancho, alto, anchos de cada letra] a partir de pdf.js; sin anchos, se estiman */
export function linesFrom(items) {
  const rows = [];
  for (const it of [...items].sort((a, b) => b[2] - a[2])) {
    const r = rows.find(r => Math.abs(r.y - it[2]) < 3.5);
    r ? r.items.push(it) : rows.push({ y: it[2], items: [it] });
  }
  return rows.sort((a, b) => b.y - a.y).map(r => {
    r.items.sort((a, b) => a[1] - b[1]);
    let text = '';
    const xs = [];
    let end = null;
    for (const [s, x, , w, , real] of r.items) {
      const cs = real?.length === s.length ? real : [...s].map(charWidth), unit = w / (cs.reduce((a, b) => a + b, 0) || 1);
      let cx = x;
      if (end !== null && x - end > 1.5 && !text.endsWith(' ')) { text += ' '; xs.push(end); }
      for (let i = 0; i < s.length; i++) { text += s[i]; xs.push(cx); cx += (cs[i] ?? 0) * unit; }
      end = x + w;
    }
    const tokens = [...text.matchAll(/\S+/g)].map(m => ({ t: m[0], x: xs[m.index] }))
      .reduce((a, k) => { if (k.t === '7' && a.length && /^[A-G][#b]?m?$/.test(a.at(-1).t)) a.at(-1).t += '7'; else a.push(k); return a; }, []); // «D 7» es D7
    const chords = tokens.map(k => ({ t: strip(k.t), x: k.x })).filter(k => isChord(k.t));
    const rest = tokens.filter(k => !isChord(strip(k.t)) && !DECOR.test(k.t));
    return { y: r.y, items: r.items, h: Math.max(...r.items.map(i => i[4])), text: text.trimEnd().replace(/\[/g, '(').replace(/\]/g, ')'), xs, tokens, chords, isChords: chords.length > 0 && rest.length === 0 };
  });
}

/** Texto de una página de pdf.js con el ancho real de cada letra, tomado de la fuente del propio PDF. */
export async function pageItems(page, OPS) {
  const [text, ops] = [await page.getTextContent(), await page.getOperatorList()], fonts = {};
  let font = '';
  ops.fnArray.forEach((fn, i) => {
    const a = ops.argsArray[i];
    if (fn === OPS.setFont) font = a[0];
    else if (fn === OPS.showText) for (const g of a[0]) if (g?.unicode) (fonts[font] ??= {})[g.unicode.normalize('NFC')] = g.width;
  });
  // Las hojas hechas para esta página escriben el estribillo con la fuente «MarChaRefrao».
  const made = id => { try { const n = page.commonObjs.get(id).name; return /MarChaRefrao/.test(n) ? 2 : /MarCha(Letra|Acorde|Titulo)/.test(n) ? 1 : 0; } catch { return 0; } };
  return text.items.filter(x => x.str?.trim()).map(x => {
    const f = fonts[x.fontName] || {}, w = [...x.str].map(c => f[c.normalize('NFC')]);
    return [x.str, x.transform[4], x.transform[5], x.width, x.height, w.every(n => n >= 0) ? w : null, made(x.fontName)];
  });
}

// Acordes escritos dentro de la propia línea de letra. «A», «E» y «Em» también son palabras en
// portugués: solo cuentan como acorde si van pegados a otro acorde seguro.
function inlineChords(text) {
  const k = text.split(/(\s+)/), 
    // «EM» en mayúsculas es la preposición, y en «Parte C» la letra es el nombre de la sección.
    ch = k.map((w, i) => (w[0] !== '[' && isChord(strip(w)) && !/^[A-G]M$/.test(strip(w)) && !/^parte$/i.test(k[i - 2] ?? '') ? strip(w) : ''));
  const sure = c => c && !['A', 'E', 'Em'].includes(c), on = ch.map(sure);
  // Ninguna frase termina en «Em», «A» o «E»: al final de la línea es un acorde.
  const last = k.findLastIndex(w => w.trim());
  if (last > 1 && ch[last] && !isShout(k.slice(0, last).join(''))) on[last] = true;
  for (let pass = 0; pass < 3; pass++) ch.forEach((c, i) => { if (c && !on[i] && (on[i - 2] || on[i + 2])) on[i] = true; });
  // El acorde se coloca sobre la palabra que le sigue, sin dejar hueco.
  return k.map((w, i) => on[i] ? `[${ch[i]}]` : /^\s+$/.test(w) && on[i - 1] && k[i + 1] && !on[i + 1] ? '' : w).join('');
}
/** Separa las hojas a dos columnas: devuelve primero la izquierda entera y después la derecha. */
export function columns(items) {
  const rows = linesFrom(items), starts = [], left = Math.min(...items.map(i => i[1]));
  for (const r of rows) r.items.forEach((it, i) => {
    const prev = r.items[i - 1], words = it[0].split(/\s+/).filter(w => /\p{L}{2}/u.test(w) && !isChord(strip(w)));
    if (words.length && (!prev || it[1] - prev[1] - prev[3] > 8)) starts.push(it);
  });
  const near = x => starts.filter(s => Math.abs(s[1] - x) < 2.5);
  const right = starts.filter(s => s[1] > left + 110).map(s => near(s[1])).sort((a, b) => b.length - a.length)[0] || [];
  if (right.length < 3) return [items];
  const x = Math.min(...right.map(s => s[1])) - 3, top = Math.max(...right.map(s => s[2])) + 16;
  let low = Math.min(...right.map(s => s[2])) - 5;
  // La columna sigue hacia abajo mientras ninguna línea de la izquierda la cruce.
  for (const r of rows) if (r.y <= low && low - r.y < 30 && r.items.some(i => i[1] >= x) && r.items.every(i => i[1] >= x || i[1] + i[3] <= x + 3)) low = r.y - 5;
  const inside = starts.filter(s => s[1] < x && s[2] < top && s[2] > low);
  if (inside.length < 3 || inside.some(s => s[1] + s[3] > x + 3)) return [items];
  const isRight = i => i[1] >= x && i[2] < top && i[2] > low;
  return [items.filter(i => !isRight(i)), items.filter(isRight)];
}
const isShout = t => { const l = t.replace(/[^\p{L}]/gu, ''); return l.length > 3 && l === l.toUpperCase(); };

export function pdfToChordPro(pages) {
  const out = [], made = pages.some(p => p.some(i => i[6]));
  let pending = null, prevY = null, chorus = false;
  const flush = () => { if (pending) { out.push(pending.tokens.map(k => (isChord(strip(k.t)) ? `[${strip(k.t)}]` : k.t)).join(' ')); pending = null; } };
  const setChorus = v => { if (v !== chorus) { if (out.at(-1) !== '') out.push(''); out.push(v ? '{soc}' : '{eoc}'); chorus = v; } };
  pages.flatMap((items, p) => columns(items).map(c => [c, p])).forEach(([items, p], n) => {
    prevY = null;
    if (n && out.length && out.at(-1) !== '') out.push('');
    for (const l of linesFrom(items)) {
      if (p === 0 && l.h >= 15) continue;                    // título
      if (prevY !== null && prevY - l.y > 24) { flush(); if (out.length && out.at(-1) !== '') out.push(''); }
      prevY = l.y;
      if (l.isChords) { flush(); if (/\p{L}{4}/u.test(l.text)) setChorus(false); pending = l; continue; }
      setChorus(made ? l.items.some(i => i[6] === 2) : isShout(l.text));
      const inline = made ? x => x : inlineChords; // en las hojas propias los acordes van siempre encima
      if (!pending) { out.push(inline(l.text)); continue; }
      const start = l.text.length - l.text.trimStart().length;
      let s = '', at = 0;
      for (const c of pending.chords) {
        let i = -1;
        // La letra cuyo borde izquierdo cae más cerca del acorde, nunca un espacio.
        for (let k = start; k < l.text.length; k++) if (l.text[k] !== ' ' && (i < 0 || Math.abs(l.xs[k] - c.x) < Math.abs(l.xs[i] - c.x))) i = k;
        if (i < 0 || c.x > l.xs[l.text.length - 1] + 12) i = l.text.length;
        i = Math.max(i, at);
        s += l.text.slice(at, i) + `[${c.t}]`; at = i;
      }
      out.push(inline(s + l.text.slice(at))); pending = null;
    }
    flush();
  });
  if (chorus) out.push('{eoc}');
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/* ---------- Diagramas de guitarra ---------- */
// De la 6.ª a la 1.ª cuerda; x = no se toca. Las formas móviles son relativas a la cejilla.
const OPEN = {
  C:'x32010', C7:'x32310', Cmaj7:'x32000', Cadd9:'x32030', D:'xx0232', Dm:'xx0231', D7:'xx0212', Dm7:'xx0211', Dmaj7:'xx0222', Dsus4:'xx0233', Dsus2:'xx0230',
  E:'022100', Em:'022000', E7:'020100', Em7:'020000', Esus4:'022200', F:'133211', Fmaj7:'xx3210', G:'320003', G7:'320001', Gmaj7:'320002', Gsus4:'330013',
  A:'x02220', Am:'x02210', A7:'x02020', Am7:'x02010', Amaj7:'x02120', Asus4:'x02230', Asus2:'x02200', B7:'x21202',
};
const E_SHAPE = { '':'022100', m:'022000', 7:'020100', m7:'020000', maj7:'021100', sus4:'022200', '7sus4':'020200' };
const A_SHAPE = { '':'x02220', m:'x02210', 7:'x02020', m7:'x02010', maj7:'x02120', sus4:'x02230', sus2:'x02200', '7sus4':'x02030' };

// Formas de acordes menos usados, relativas a la nota de la 5.ª cuerda.
const RARE = { 6:[0,2,2,2,2], m6:[0,2,2,1,2], dim:[0,1,2,1], dim7:[0,1,-1,1], aug:[0,-1,-2,-2,-3], 9:[0,-1,0,0,0], m9:[0,-2,0,0,0], add9:[0,2,4,2,0], madd9:[0,2,4,1,0], m7b5:[0,1,0,1] };
const RARE_OPEN = { G6:'320000', 'F#m11':'2x2200', Em6:'022020', D6:'xx0202', C6:'x32210', F6:'xx3231', Gm6:'3x233x', 'A#6':'x13333', Daug:'xx0332', Caug:'x32110', A9:'x02423', Dadd9:'x54230', Eadd9:'024100', Fadd9:'xx3213', Gadd9:'3x0203', Emadd9:'024000', Dmadd9:'x53230', Dadd11:'x54030', B7add11:'x21200', 'E(b9)':'023100', 'E7sus4(b9)':'003430' };

export function fingering(chord) {
  const c = parseChord(chord);
  if (!c) return null;
  const q = { M:'', maj:'', '-':'m', min:'m', M7:'maj7', '7M':'maj7', 'm(7)':'m7', 4:'sus4', sus:'sus4' }[c.quality] ?? c.quality;
  const root = SHARP[pc(c.root)];
  if (OPEN[root + q]) return OPEN[root + q].split('').map(f => (f === 'x' ? -1 : +f));
  const e = (pc(root) - 4 + 12) % 12, a = (pc(root) - 9 + 12) % 12;
  const pick = E_SHAPE[q] && (!A_SHAPE[q] || e <= a) ? [E_SHAPE[q], e] : A_SHAPE[q] ? [A_SHAPE[q], a] : null;
  if (pick) return pick[0].split('').map(f => (f === 'x' ? -1 : +f + pick[1]));
  const r = { mdim:'dim', '°':'dim', 'º':'dim', '+':'aug' }[q] ?? q, rare = RARE_OPEN[root + r];
  if (rare) return rare.split('').map(f => (f === 'x' ? -1 : +f));
  if (!RARE[r]) return null;
  const low = Math.min(...RARE[r]), b = a + low < (low < 0 ? 1 : 0) ? a + 12 : a;
  return [-1, ...RARE[r].map(n => b + n), ...(RARE[r].length < 5 ? [-1] : [])];
}

/* ---------- Ukelele, piano y tonalidad ---------- */
const INTERVALS = { '':[0,4,7], m:[0,3,7], 7:[0,4,7,10], m7:[0,3,7,10], maj7:[0,4,7,11], '+7':[0,4,7,11], M7:[0,4,7,11], '7M':[0,4,7,11], sus4:[0,5,7], 4:[0,5,7], sus2:[0,2,7], add9:[0,2,4,7], 9:[0,2,4,10], 6:[0,4,7,9], m6:[0,3,7,9], madd9:[0,2,3,7], m7b5:[0,3,6,10], '7sus4':[0,5,7,10], m11:[0,3,5,7,10], dim7:[0,3,6,9], dim:[0,3,6], '°':[0,3,6], 'º':[0,3,6], aug:[0,4,8], '+':[0,4,8] };

export function notesOf(chord) {
  const c = parseChord(chord), iv = c && INTERVALS[c.quality];
  return iv ? iv.map(i => (pc(c.root) + i) % 12) : null;
}

/** Busca la digitación más cómoda de ukelele (sol-do-mi-la) que contenga las notas del acorde. */
export function ukulele(chord) {
  const notes = notesOf(chord);
  if (!notes) return null;
  const strings = [7, 0, 4, 9].map(open => [...Array(10).keys()].filter(f => notes.includes((open + f) % 12)));
  let best = null, cost = Infinity;
  for (const a of strings[0]) for (const b of strings[1]) for (const c of strings[2]) for (const d of strings[3]) {
    const f = [a, b, c, d], used = f.filter(Boolean);
    if (new Set(f.map((x, i) => ([7, 0, 4, 9][i] + x) % 12)).size < notes.length) continue;
    const span = used.length ? Math.max(...used) - Math.min(...used) : 0;
    if (span > 3) continue;
    const k = a + b + c + d + span + (Math.max(...f) > 4 ? 4 : 0);
    if (k < cost) { cost = k; best = f; }
  }
  return best;
}

/** Tonalidad más probable según los acordes usados (primero y último pesan más). */
export function guessKey(chords) {
  const list = chords.map(parseChord).filter(Boolean);
  if (!list.length) return null;
  let best = null, top = -1;
  for (const c of list) {
    const minor = /^m(?!aj)/.test(c.quality), root = pc(c.root);
    const scale = minor ? { 0:1, 3:0, 5:1, 7:1, 8:0, 10:0 } : { 0:0, 2:1, 4:1, 5:0, 7:0, 9:1 };
    let s = 0;
    for (const x of list) {
      const d = (pc(x.root) - root + 12) % 12;
      if (d in scale && !!scale[d] === /^m(?!aj)/.test(x.quality)) s++;
    }
    const same = x => pc(x.root) === root && /^m(?!aj)/.test(x.quality) === minor;
    s += (same(list.at(-1)) ? list.length * .12 : 0) + (same(list[0]) ? list.length * .12 : 0);
    if (s > top) { top = s; best = c.root + (minor ? 'm' : ''); }
  }
  return best;
}

/* ---------- Tocar a tiempo ---------- */
/** Despliega las repeticiones: ["D G (2x)"] -> D G D G. Cada paso recuerda su sección. */
export function expand(prog) {
  const out = [];
  prog.forEach((sec, si) => sec.l.forEach(line => {
    let group = [];
    const flush = n => { for (let i = 0; i < n; i++) group.forEach(c => out.push({ c, sec: si })); group = []; };
    for (const w of line.split(' ')) {
      const rep = /^\(?(?:(\d+)x|x(\d+))\)?$/i.exec(w), c = w.replace(/[()]/g, '');
      if (rep) flush(+(rep[1] || rep[2])); else if (isChord(c)) group.push(c);
    }
    flush(1);
  }));
  return out;
}

const isEasy = c => { const p = parseChord(c), f = fingering(c); return !!f && f.includes(0) && !(p.root === 'F' && p.quality === ''); };
/** Cejilla (0-7) con la que más acordes se tocan en postura abierta; a igualdad, la más baja. */
export function easyCapo(chords, steps = 0) {
  let best = 0, top = -1;
  for (let k = 0; k <= 7; k++) {
    const n = chords.filter(c => isEasy(transpose(c, steps - k))).length;
    if (n > top) { top = n; best = k; }
  }
  return best;
}
