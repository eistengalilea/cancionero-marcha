// js/i18n.js lee el idioma del navegador; aquí basta con un sustituto mínimo.
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { documentElement: {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { transpose, display, isChord, parseChordPro, chordsIn, pdfToChordPro, fingering, ukulele, notesOf, guessKey, expand, easyCapo } from '../js/music.js';
const { detectPitch } = await import('../js/tools.js');

test('transporta raíz, calidad y bajo', () => {
  assert.equal(transpose('F#m7', 1), 'Gm7');
  assert.equal(transpose('D/F#', -2), 'C/E');
  assert.equal(transpose('B', 1), 'C');
  assert.equal(transpose('Bb', 0), 'Bb');
  assert.equal(transpose('A', 1, 'b'), 'Bb');
});
test('ida y vuelta: 12 semitonos no cambian nada', () => { for (const c of ['C', 'F#m', 'G7', 'A/C#']) assert.equal(transpose(c, 12), c); });
test('notación silábica', () => { assert.equal(display('F#m7/C#', 'solfa'), 'Fa♯m7/Do♯'); });
test('no confunde palabras con acordes', () => { for (const w of ['Deus', 'Amor', 'Eu', 'Grande', '(2x)']) assert.ok(!isChord(w)); });
test('ChordPro', () => {
  const b = parseChordPro('{title: x}\n[C]uno d[G]os\n\n{soc}\n[Am]tres\n{eoc}');
  assert.equal(b.length, 2); assert.equal(b[1].chorus, true); assert.deepEqual(chordsIn(b), ['C', 'G', 'Am']);
});
test('PDF: coloca cada acorde sobre su letra', () => {
  const it = (s, x, y, h = 12) => [s, x, y, s.length * 6, h];
  const out = pdfToChordPro([[it('Titulo', 50, 800, 16), it('Intro: G D', 50, 760), it('G', 50, 720), it('Am', 98, 720), it('caminar juntos', 50, 706), it('D', 50, 660), it('CANTAMOS HOY', 50, 646)]]);
  assert.equal(out, 'Intro: [G] [D]\n\n[G]caminar [Am]juntos\n\n{soc}\n[D]CANTAMOS HOY\n{eoc}\n');
});
test('digitaciones: solo notas del acorde', () => {
  for (const r of ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) for (const q of ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2']) {
    const n = notesOf(r + q), g = fingering(r + q), u = ukulele(r + q);
    g.forEach((f, i) => f >= 0 && assert.ok(n.includes(([4, 9, 2, 7, 11, 4][i] + f) % 12), `${r + q} guitarra ${g}`));
    assert.ok(u, r + q); u.forEach((f, i) => assert.ok(n.includes(([7, 0, 4, 9][i] + f) % 12)));
  }
});
test('tonalidad', () => { assert.equal(guessKey(['D', 'G', 'D', 'A7', 'Em', 'A', 'D']), 'D'); assert.equal(guessKey(['Am', 'F', 'G', 'C', 'E', 'Am']), 'Am'); });
test('afinador: reconoce las seis cuerdas', () => {
  for (const f of [82.41, 110, 146.83, 196, 246.94, 329.63]) {
    const b = Float32Array.from({ length: 4096 }, (_, i) => .2 * Math.sin(2 * Math.PI * f * i / 48000) + .1 * Math.sin(4 * Math.PI * f * i / 48000));
    assert.ok(Math.abs(1200 * Math.log2(detectPitch(b, 48000) / f)) < 5, `${f} -> ${detectPitch(b, 48000)}`);
  }
});
test('catálogo: ids únicos y acordes reconocibles', () => {
  const s = JSON.parse(fs.readFileSync(new URL('../data/canciones.json', import.meta.url)));
  assert.equal(new Set(s.map(x => x.id)).size, s.length);
  for (const x of s) { assert.ok(x.chords || x.lyrics || x.audio || x.repo);
    for (const k of x.repo || []) assert.ok(fs.existsSync(new URL(`../pdf/${k === 'chords' ? 'acordes' : 'letras'}/${x.files[k]}`, import.meta.url)), x.files[k]); for (const k of x.prog || []) for (const l of k.l) for (const w of l.split(' ')) assert.ok(isChord(w.replace(/[()]/g, '')) || /^\(?(\d+x|x\d+)\)?$|^\|$/.test(w), `${x.id}: ${w}`); }
});
test('repeticiones y cejilla fácil', () => {
  assert.equal(expand([{ t: 'intro', l: ['D G (2x) A', 'E (x2)'] }]).map(x => x.c).join(' '), 'D G D G A E E');
  assert.equal(easyCapo(['Ab', 'Db', 'Eb', 'Fm']), 1);
  assert.equal(easyCapo(['G', 'C', 'D']), 0);
});
test('cambios marcados: caben en un enlace sin perder precisión', async () => {
  const { encodeTaps, decodeTaps } = await import('../js/play.js');
  assert.deepEqual(decodeTaps(encodeTaps([1.2, 3.4, 0.5])), [1.2, 3.4, 0.5]); assert.deepEqual(decodeTaps(''), []);
});
test('PDF: acordes mezclados con la letra, sin confundir palabras portuguesas', () => {
  const l = t => [t, 50, 700, t.length * 6, 12];
  const one = t => pdfToChordPro([[l(t)]]).trim();
  assert.equal(one('Em ti a vida'), 'Em ti a vida');
  assert.equal(one('E A vida'), 'E A vida');
  assert.equal(one('D A palavra viva G'), '[D] [A]palavra viva [G]');
  assert.equal(one('Am7 D7 murmurar'), '[Am7] [D7]murmurar');
});

test('hojas a dos columnas: cada columna se lee entera y «EM» no es un acorde', () => {
  const it = (t, x, y) => [t, x, y, t.length * 5, 11];
  const page = [];
  ['uma linha', 'outra linha', 'mais linha'].forEach((t, i) => { page.push(it('G', 50, 712 - i * 24), it(t, 50, 700 - i * 24)); });
  ['direita um', 'direita dois', 'direita tres'].forEach((t, i) => { page.push(it('D', 310, 712 - i * 24), it(t, 310, 700 - i * 24)); });
  const out = pdfToChordPro([page]);
  assert.match(out, /\[G\]uma linha\n\[G\]outra linha\n\[G\]mais linha\n\n\[D\]direita um\n/);
  assert.doesNotMatch(pdfToChordPro([[it('G', 50, 712), it('VENTOS EM CADA', 50, 700)]]), /\[EM\]/);
});

test('catálogo: idioma en todas y versiones en idiomas distintos', () => {
  const s = JSON.parse(fs.readFileSync(new URL('../data/canciones.json', import.meta.url))), g = {};
  for (const x of s) { assert.match(x.lang, /^(es|pt|it|fr|la|en|ca|gl)$/, x.id); if (x.group) (g[x.group] ??= []).push(x.lang); }
  for (const [k, l] of Object.entries(g)) { assert.ok(l.length > 1, k); assert.equal(new Set(l).size, l.length, k); }
});
