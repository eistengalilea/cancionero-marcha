import { t, LANGS, getLang, setLang } from './i18n.js?v=21';
import { mark } from './brand.js?v=21';
import { DRIVE_API_KEY, SOCIAL, TUTORIAL } from './config.js?v=21';
import { pageItems, transpose, display, isChord, parseChordPro, chordsIn, pdfToChordPro, fingering, ukulele, notesOf, guessKey, easyCapo } from './music.js?v=21';
import { mountTools } from './tools.js?v=21';
import { mountPlay, stopPlay, decodeTaps, encodeTaps } from './play.js?v=21';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('cm.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cm.' + k, JSON.stringify(v)); } catch { /* almacenamiento lleno o bloqueado */ } },
};
// Las categorías siguen el índice temático del cancionero GVX DAVIDA, más las propias de MarCha (himnos, cordero, infantil) y Taizé.
const TAGS = ['hinos','adviento','cuaresma','entrada','perdao','gloria','aleluia','ofrendas','santo','cordeiro','paz','pai-nosso','gracias','cristo','maria','marista','solidaridad','salmos','estribillo','vocacion','espiritu','taize','infantil'];
// Idiomas de las canciones. «x» reúne el latín y los demás idiomas con pocas canciones.
const SLANGS = ['es','pt','it','fr','x'];
const LNAME = { es:'Español', pt:'Português', it:'Italiano', fr:'Français', la:'Latín', en:'English', ca:'Català', gl:'Galego' };
const slang = s => (SLANGS.includes(s.lang) ? s.lang : 'x');
const prefs = { notation:'solfa', accidental:'auto', hide:false, size:1, cols:1, instrument:'guitar', speed:3, bpm:90, beats:4, strum:true, click:false, loop:false, ...store.get('prefs', {}) };
const savePrefs = () => store.set('prefs', prefs);
let songs = [], byId = new Map(), groups = [], scrollTimer = null, leaveView = null;

let toastTimer;
function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), 2600); }

// Iconos macizos y de esquinas redondeadas, como los símbolos del manual (blanco sobre círculo azul).
const ICON = {
  list:'<rect x="3" y="5" width="13" height="3" rx="1.5"/><rect x="3" y="10.5" width="13" height="3" rx="1.5"/><rect x="3" y="16" width="7" height="3" rx="1.5"/><path d="M16 13.5a1.5 1.5 0 0 1 3 0V16h2.500a1.5 1.5 0 0 1 0 3H19v2.500a1.5 1.5 0 0 1-3 0V19h-2.500a1.5 1.5 0 0 1 0-3H16z"/>',
  share:'<path d="M12 1.800l5.6 5.600a1.5 1.5 0 0 1-2.1 2.100L13.5 7.500V15a1.5 1.5 0 0 1-3 0V7.500l-2 2a1.5 1.5 0 0 1-2.1-2.100z"/><path d="M4 11.500a1.5 1.5 0 0 1 3 0V18h10v-6.500a1.5 1.5 0 0 1 3 0V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
  print:'<rect x="7" y="2.5" width="10" height="5" rx="1.2"/><path d="M4.5 8.500h15A2.5 2.5 0 0 1 22 11v5a2 2 0 0 1-2 2h-1v-4.500H5V18H4a2 2 0 0 1-2-2v-5a2.5 2.5 0 0 1 2.5-2.500z"/><rect x="7" y="15" width="10" height="6.5" rx="1.2"/>',
  slides:'<rect x="2" y="3.5" width="20" height="13.5" rx="2.5"/><rect x="7" y="18.5" width="10" height="3" rx="1.5"/>',
  tuner:'<path d="M7 2a1.500 1.500 0 0 1 1.500 1.500V9a3.500 3.500 0 0 0 7 0V3.500a1.500 1.500 0 0 1 3 0V9a6.500 6.500 0 0 1-5 6.300V20.500a1.500 1.500 0 0 1-3 0V15.300A6.500 6.500 0 0 1 5.500 9V3.500A1.500 1.500 0 0 1 7 2z"/>',
  metro:'<path fill-rule="evenodd" d="M9.600 2h4.800a2 2 0 0 1 1.900 1.500l1.100 4-2.300 2.800L13.700 5h-3.400L7.600 15h4.600l6.300-7.700a1.300 1.300 0 0 1 2 1.700l-1.600 2 2.300 8.400a2 2 0 0 1-1.900 2.600H4.700a2 2 0 0 1-1.900-2.600l4.900-15.900A2 2 0 0 1 9.600 2z"/>',
  dict:'<path fill-rule="evenodd" d="M4.500 2h15A1.500 1.500 0 0 1 21 3.500v17a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 20.500v-17A1.500 1.500 0 0 1 4.500 2zM5.500 6.500v4h5.500v-4zm7.500 0v4h5.500v-4zm-7.500 6v6.500h5.500v-6.500zm7.500 0v6.500h5.500v-6.500z"/><circle cx="12" cy="15.700" r="2.600"/>',
  cart:'<path fill-rule="evenodd" d="M6.500 2H19a1.500 1.500 0 0 1 1.500 1.500v17A1.500 1.500 0 0 1 19 22H6.500a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zM6.500 17.500a1 1 0 0 0 0 2H18v-2zM15 5.500l-5 1.200v5.100a2.100 2.100 0 1 0 1.600 2V9l1.900-.500v2.300a2.100 2.100 0 1 0 1.500 2z"/>',
  plus:'<path d="M12 4a1.600 1.600 0 0 1 1.600 1.600v4.800h4.800a1.600 1.600 0 0 1 0 3.200h-4.800v4.800a1.600 1.600 0 0 1-3.200 0v-4.800H5.600a1.600 1.600 0 0 1 0-3.200h4.800V5.600A1.600 1.600 0 0 1 12 4z"/>',
  check:'<path d="M19.800 6.200a1.600 1.600 0 0 1 0 2.300l-9 9a1.600 1.600 0 0 1-2.300 0l-4.300-4.300a1.600 1.600 0 0 1 2.300-2.300l3.200 3.200 7.800-7.900a1.600 1.600 0 0 1 2.300 0z"/>',
  close:'<path d="M5.300 5.300a1.700 1.700 0 0 1 2.400 0L12 9.600l4.300-4.300a1.700 1.700 0 0 1 2.400 2.400L14.400 12l4.300 4.300a1.700 1.700 0 0 1-2.400 2.400L12 14.400l-4.300 4.300a1.700 1.700 0 0 1-2.400-2.400L9.600 12 5.300 7.700a1.700 1.700 0 0 1 0-2.400z"/>',
  theme:'<path d="M20.5 14.300A9 9 0 0 1 9.7 3.500a1 1 0 0 0-1.3-1.2 10.2 10.2 0 1 0 13.3 13.3 1 1 0 0 0-1.2-1.300z"/>',
  search:'<path fill-rule="evenodd" d="M10.5 2.500a8 8 0 1 0 4.7 14.500l4 4a1.5 1.5 0 0 0 2.1-2.100l-4-4A8 8 0 0 0 10.5 2.500zm0 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10z"/>',
};
const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

/* ---------- Marco ---------- */
function frame(route) {
  const nav = [['canciones', 'songs'], ['listas', 'lists'], ['herramientas', 'tools'], ['tutorial', 'tutorial']];
  $('#top').innerHTML = `<a class="skip" href="#main">${t('songs')}</a><a class="brand" href="#/" aria-label="MarCha, ${t('book')}">${mark('word')}<span>${t('book')}</span></a>
  <nav>${nav.map(([h, k]) => `<a href="#/${h}" ${route === h ? 'aria-current="page"' : ''}>${k === 'lists' ? `<span class="full">${t(k)}</span><span class="abbr" aria-hidden="true">${t('listsShort')}</span>` : t(k)}</a>`).join('')}</nav>
  <div class="top-end"><div class="langs" role="group" aria-label="${t('lang')}">${Object.entries(LANGS).map(([l, [c, n]]) => `<button data-lang="${l}" lang="${l}" title="${n}" aria-label="${n}" aria-pressed="${l === getLang()}">${c}</button>`).join('')}</div><button class="sq" id="theme" aria-label="${t('theme')}" title="${t('theme')}">${icon('theme')}</button></div>`;
  $$('[data-lang]').forEach(b => b.onclick = () => { setLang(b.dataset.lang); render(); });
  $('#theme').onclick = () => {
    const r = document.documentElement, dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    r.dataset.theme = dark ? 'light' : 'dark'; localStorage.setItem('cm.theme', r.dataset.theme);
  };
  $('.skip').onclick = e => { e.preventDefault(); $('#main').focus(); };
  $('#foot').innerHTML = `${mark('logo', 'MarCha')}<nav class="soc" aria-label="${t('social')}">${SOCIAL.map(([n, u, d]) => `<a href="${u}" target="_blank" rel="noopener" aria-label="${n}" title="${n}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></a>`).join('')}</nav>`;
}

// Las versiones de una canción en varios idiomas forman un grupo y ocupan una sola línea del índice.
function pick(vs, lang) {
  const ui = getLang(), order = [lang, ui, ui === 'gl' ? 'pt' : '', 'es'].filter(Boolean);
  for (const l of order) { const v = vs.find(x => slang(x) === l); if (v) return v; }
  return vs[0];
}
const row = s => `<li>${cartBtn(s)}<a class="song" href="#/c/${s.id}"><span class="s-t">${esc(s.title)}</span><span class="s-a">${esc([s.artist, s.year, ...s.vers.filter(v => v !== s).map(v => v.title)].filter(Boolean).join(' · '))}</span><span class="s-m"><span class="s-l">${s.vers.map(v => `<abbr title="${LNAME[v.lang]}">${v.lang}</abbr>`).join('')}</span>${s.key ? `<em>${esc(display(s.key, prefs.notation))}</em>` : ''}${s.audio ? `<small>${t('audio')}</small>` : ''}</span></a></li>`;

/* ---------- Inicio ---------- */
function home(main) {
  const anthems = songs.filter(s => s.year).sort((a, b) => b.year.localeCompare(a.year));
  const recent = store.get('recent', []).map(id => byId.get(id)).filter((s, i, a) => s && a.findIndex(x => x?.vers === s.vers) === i).slice(0, 6);
  main.innerHTML = `<section class="hero"><div class="wrap"><div><h1>${t('lead')}</h1>
    <form class="search" role="search">${icon('search')}<input type="search" name="q" placeholder="${t('search')}" aria-label="${t('search')}" autocomplete="off"><button>${t('searchBtn')}</button></form></div>${mark('symbol')}</div></section>
    <div class="wrap">
    <div class="duo${recent.length ? '' : ' one'}">${recent.length ? `<section><h2>${t('recent')}</h2><ul class="songs">${recent.map(row).join('')}</ul></section>` : ''}
    <section><h2>${t('byLang')}</h2><p class="lgs">${SLANGS.map(l => `<a href="#/canciones?g=${l}"><b>${l === 'x' ? t('otherLang') : LNAME[l]}</b> <small>${groups.filter(g => g.some(s => slang(s) === l)).length}</small></a>`).join('')}</p>
<p><a class="more" href="#/canciones">${t('all')} (${groups.length})</a></p></section></div>
    <section><h2>${t('browse')}</h2><p class="tiles">${TAGS.map((k, i) => `<a class="k${(i + 2 * Math.floor(i / 5)) % 5}" href="#/canciones?s=${k}"><small>${groups.filter(g => g.some(s => s.tags.includes(k))).length}</small><b>${t(k)}</b></a>`).join('')}</p></section>
    <section><h2>${t('anthems')}</h2><ol class="way">${anthems.map(s => `<li>${mark('star')}<a href="#/c/${s.id}"><time>${s.year.replace(/-20/, '–')}</time><span>${esc(s.title)}</span></a></li>`).join('')}</ol></section></div>`;
  $('.search', main).onsubmit = e => { e.preventDefault(); location.hash = '#/canciones?q=' + encodeURIComponent(e.target.q.value.trim()); };
}

/* ---------- Tutorial ---------- */
// El vídeo sale en el idioma de la página; si ese idioma todavía no tiene, en otro que sí lo tenga.
function tutorial(main) {
  const ui = getLang(), l = [ui, 'es', 'pt', 'gl'].find(x => TUTORIAL[x]), v = l && TUTORIAL[l], yt = v && /(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/.exec(v)?.[1];
  main.innerHTML = `<div class="wrap tut"><h1 class="page">${t('tutTitle')}</h1><p>${t('tutLead')}</p>
    ${!v ? `<div class="soon">${mark('star')}<p>${t('tutSoon')}</p></div>` : yt ? `<iframe src="https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1" title="${t('tutTitle')}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>` : `<video controls playsinline preload="metadata" src="${esc(v)}"${/^videos\/.*\.mp4$/.test(v) ? ` poster="${esc(v.replace(/mp4$/, "jpg"))}"` : ""} aria-label="${t('tutTitle')}"></video>`}
    ${v && l !== ui ? `<p class="note">${t('tutOther')}</p>` : ''}</div>`;
}

/* ---------- Índice ---------- */
function index(main, qs) {
  const st = { q: qs.get('q') || '', s: qs.get('s') || '', f: qs.get('f') || '', g: qs.get('g') || '' };
  main.innerHTML = `<div class="wrap"><h1 class="page">${t('songs')}</h1>
    <form class="search" role="search">${icon('search')}<input type="search" name="q" value="${esc(st.q)}" placeholder="${t('search')}" aria-label="${t('search')}" autocomplete="off"></form>
    <div class="filters"><div class="seg" role="group" aria-label="${t('songLang')}">${['', ...SLANGS].map(l => `<button data-g="${l}">${l === '' ? t('allLang') : l === 'x' ? t('otherLang') : LNAME[l]}</button>`).join('')}</div>
    <div class="seg" role="group">${[['', 'fAll'], ['a', 'fChords'], ['m', 'fAudio'], ['f', 'fFav']].map(([v, k]) => `<button data-f="${v}">${t(k)}</button>`).join('')}</div>
    <p class="chips">${TAGS.map(k => `<button class="chip" data-s="${k}">${t(k)}</button>`).join('')}</p></div>
    <p class="count" role="status"></p><nav class="letters" aria-label="${t('index')}"></nav><div id="res"></div></div>`;
  const favs = store.get('favs', []);
  const draw = () => {
    $$('[data-f]', main).forEach(b => b.setAttribute('aria-pressed', b.dataset.f === st.f));
    $$('[data-s]', main).forEach(b => b.setAttribute('aria-pressed', b.dataset.s === st.s));
    $$('[data-g]', main).forEach(b => b.setAttribute('aria-pressed', b.dataset.g === st.g));
    const words = st.q.trim().split(/\s+/).filter(Boolean);
    // «G Am D» busca canciones con esos acordes; el resto busca por texto.
    const byChord = words.length > 1 && words.every(isChord);
    const ok = s => (!st.g || slang(s) === st.g) && (!st.s || s.tags.includes(st.s)) && (st.f !== 'a' || s.prog) && (st.f !== 'm' || s.audio) && (st.f !== 'f' || favs.includes(s.id))
      && (byChord ? words.every(w => s.used.includes(w)) : words.every(w => s.find.includes(fold(w))));
    // De cada canción se enseña la versión que cumple los filtros, mejor en el idioma elegido.
    const hit = groups.map(g => g.filter(ok)).filter(g => g.length).map(g => pick(g, st.g)).sort((a, b) => a.sort.localeCompare(b.sort, 'es'));
    $('.count', main).textContent = t('count', hit.length);
    const g = new Map();
    for (const s of hit) { const l = /[a-z]/.test(s.sort[0]) ? s.sort[0].toUpperCase() : '#'; g.set(l, [...(g.get(l) || []), s]); }
    $('.letters', main).innerHTML = g.size > 3 ? [...g.keys()].map(l => `<button data-l="${l}">${l}</button>`).join('') : '';
    $('#res', main).innerHTML = hit.length ? [...g].map(([l, x]) => `<section class="grp" id="l-${l}"><h2>${l}</h2><ul class="songs">${x.map(row).join('')}</ul></section>`).join('') : `<p class="empty">${t('none')} <button class="txt" id="clr">${t('clear')}</button></p>`;
    $$('[data-l]', main).forEach(b => b.onclick = () => document.getElementById('l-' + b.dataset.l).scrollIntoView({ behavior: 'smooth' }));
    const c = $('#clr', main); if (c) c.onclick = () => { st.q = st.s = st.f = st.g = ''; $('input', main).value = ''; draw(); };
    const p = new URLSearchParams(Object.entries(st).filter(([, v]) => v)).toString();
    history.replaceState(null, '', '#/canciones' + (p ? '?' + p : ''));
  };
  $('.search', main).onsubmit = e => { e.preventDefault(); e.target.q.blur(); };
  $('input', main).oninput = e => { st.q = e.target.value; draw(); };
  $$('[data-f]', main).forEach(b => b.onclick = () => { st.f = b.dataset.f; draw(); });
  $$('[data-g]', main).forEach(b => b.onclick = () => { st.g = b.dataset.g; draw(); });
  $$('[data-s]', main).forEach(b => b.onclick = () => { st.s = st.s === b.dataset.s ? '' : b.dataset.s; draw(); });
  draw();
}

/* ---------- Diagramas ---------- */
function fretSvg(f, n) {
  if (!f) return `<p class="noshape">${t('noShape')}</p>`;
  const used = f.filter(x => x > 0), base = Math.max(...f) > 4 ? Math.min(...used) : 1, gap = 12, w = (n - 1) * gap, x0 = 16;
  let s = '';
  for (let i = 0; i < n; i++) s += `<path d="M${x0 + i * gap} 16v56"/>`;
  for (let i = 0; i <= 4; i++) s += `<path d="M${x0} ${16 + i * 14}h${w}" ${i === 0 && base === 1 ? 'stroke-width="3"' : ''}/>`;
  f.forEach((v, i) => {
    const x = x0 + i * gap;
    s += v < 0 ? `<path d="M${x - 3} 6l6 6m0-6l-6 6"/>` : v === 0 ? `<circle cx="${x}" cy="9" r="3" fill="none"/>` : `<circle class="dot" cx="${x}" cy="${16 + (v - base) * 14 + 7}" r="4.6"/>`;
  });
  return `<svg viewBox="0 0 ${x0 + w + 12} 76" aria-hidden="true">${s}${base > 1 ? `<text x="0" y="27">${base}</text>` : ''}</svg>`;
}
function pianoSvg(notes) {
  if (!notes) return `<p class="noshape">${t('noShape')}</p>`;
  const W = [0, 2, 4, 5, 7, 9, 11], B = { 1: 1, 3: 2, 6: 4, 8: 5, 10: 6 };
  return `<svg class="pn" viewBox="0 0 100 56" aria-hidden="true">${W.map((n, i) => `<rect x="${1 + i * 14}" y="1" width="14" height="54" class="${notes.includes(n) ? 'hit' : 'wk'}"/>`).join('')}${Object.entries(B).map(([n, i]) => `<rect x="${1 + i * 14 - 4.5}" y="1" width="9" height="33" class="${notes.includes(+n) ? 'hit' : 'bk'}"/>`).join('')}</svg>`;
}
const diagram = (c, inst) => inst === 'piano' ? pianoSvg(notesOf(c)) : inst === 'uke' ? fretSvg(ukulele(c), 4) : fretSvg(fingering(c), 6);

/* ---------- Hoja: texto con acordes ---------- */
async function readPdf(data) {
  const pdf = await import('../vendor/pdf.min.mjs');
  pdf.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdf.getDocument({ data }).promise, pages = [];
  // Las hojas hechas para este cancionero llevan dentro el texto en ChordPro, con cada acorde en su sílaba exacta.
  const made = (await doc.getMetadata().catch(() => null))?.info?.Subject;
  if (made?.startsWith('chordpro:')) return made.slice(9);
  for (let i = 1; i <= doc.numPages; i++) {
    pages.push(await pageItems(await doc.getPage(i), pdf.OPS));
  }
  return pdfToChordPro(pages);
}
/* ---------- Archivos del repositorio ---------- */
// «repo» en los datos dice qué archivos ya están en el repositorio. Para el resto, si el archivo está en pdf/acordes, pdf/letras o audios (con su nombre original) se usa ese;
// si no, se abre el del Drive de MarCha.
const DIRS = { chords: 'pdf/acordes/', lyrics: 'pdf/letras/', audio: 'audios/' };
const found = new Map();
async function probe(url) {
  try { return (await fetch(url, { method: 'HEAD' })).ok; } catch { return !!(await globalThis.caches?.match(url)); }
}
function localFile(s, kind) {
  const key = kind + s.id;
  if (!s.files?.[kind]) return null;
  if (s.repo?.includes(kind)) return DIRS[kind] + encodeURIComponent(s.files[kind]);
  if (!found.has(key)) found.set(key, (async () => {
    const name = s.files[kind].replace(/\.wma$/, '.mp3');
    // macOS guarda los acentos descompuestos: se prueban las dos formas.
    for (const n of new Set([name.normalize('NFC'), name.normalize('NFD')])) { const url = DIRS[kind] + encodeURIComponent(n); if (await probe(url)) return url; }
    return null;
  })());
  return found.get(key);
}
const sheetCache = new Map();
async function getSheet(s, file) {
  const local = store.get('sheet.' + s.id, null);
  if (local) return { text: local, local: true };
  if (sheetCache.has(s.id)) return { text: sheetCache.get(s.id) };
  const id = s.chords || s.lyrics;
  if (!file && (!DRIVE_API_KEY || !id)) return null;
  const r = await fetch(file || `https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${DRIVE_API_KEY}`);
  if (!r.ok) throw new Error('drive ' + r.status);
  const text = await readPdf(await r.arrayBuffer());
  sheetCache.set(s.id, text);
  return { text };
}

function lineHtml(parts, show) {
  // Divide en palabras para que ningún acorde parta una palabra al saltar de línea.
  const segs = [];
  for (const p of parts) {
    const w = p.text.match(/\s*\S+\s*/g) || [p.text];
    // El acorde flota sobre el texto; solo se abre hueco si no cabe antes del siguiente acorde.
    const gap = p.chord && p !== parts.at(-1) ? show(p.chord).length * .72 + .6 - p.text.length * .5 : 0;
    w.forEach((x, i) => segs.push({ c: i ? null : p.chord, x, gap: i === w.length - 1 && gap > 0 ? gap.toFixed(2) : 0 }));
  }
  let html = '', glue = false;
  segs.forEach((s, i) => {
    const next = segs[i + 1], joined = next && s.x && !/\s$/.test(s.x) && !/^\s/.test(next.x) && next.x;
    if (joined && !glue) { html += '<span class="wd">'; glue = true; }
    html += `<span class="sg"${s.gap ? ` style="padding-right:${s.gap}em"` : ''}>${s.c ? `<b>${esc(show(s.c))}</b>` : ''}<span>${esc(s.x) || '&nbsp;'}</span></span>`;
    if (!joined && glue) { html += '</span>'; glue = false; }
  });
  return html;
}

/** Texto ChordPro de una canción: con acordes («chords») o la hoja de letra si la tiene («lyrics»). */
async function sheetText(s, kind) {
  const [c, l] = await Promise.all([localFile(s, 'chords'), localFile(s, 'lyrics')]);
  if (kind === 'lyrics' && l) { const r = await fetch(l); if (!r.ok) throw new Error(l); return readPdf(await r.arrayBuffer()); }
  const r = await getSheet(s, c || (!s.prog && l)); if (!r) throw new Error('sheet ' + s.id);
  return r.text;
}
const asset = async f => { const r = await fetch(new URL('../' + f, import.meta.url)); if (!r.ok) throw new Error(f); return new Uint8Array(await r.arrayBuffer()); };
const busy = async (b, f) => { if (b.disabled) return; b.disabled = true; b.setAttribute('aria-busy', 'true'); try { await f(); } catch (e) { console.error(e); toast(t('dlFail')); } finally { b.disabled = false; b.removeAttribute('aria-busy'); } };
function saveAs(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/* ---------- Mi cancionero ---------- */
// Cada canción se guarda con el tono y la cejilla que tenga al añadirla: [{ id, t, c }].
const cart = () => store.get('cart', []).filter(i => byId.has(i.id));
const hasText = s => !!(s.prog || s.repo?.includes('lyrics'));
let here = null, drawCart = () => {};
function cartBtn(s, full) {
  if (!hasText(s)) return '';
  const on = cart().some(i => i.id === s.id);
  return `<button class="${full ? 'btn tocart' : 'addc'}" data-cart="${s.id}" ${full ? 'data-full' : ''} aria-pressed="${on}"${full ? '' : ` aria-label="${esc(t('cartAdd') + ': ' + s.title)}" title="${t(on ? 'cartOn' : 'cartAdd')}"`}>${icon(on ? 'check' : 'plus')}${full ? `<span>${t(on ? 'cartOn' : 'cartAdd')}</span>` : ''}</button>`;
}
function setCart(l) {
  store.set('cart', l);
  $$('[data-cart]').forEach(b => {
    const on = l.some(i => i.id === b.dataset.cart); if ((b.getAttribute('aria-pressed') === 'true') === on) return;
    b.setAttribute('aria-pressed', on); $('.ic', b).outerHTML = icon(on ? 'check' : 'plus');
    if ('full' in b.dataset) $('span', b).textContent = t(on ? 'cartOn' : 'cartAdd'); else b.title = t(on ? 'cartOn' : 'cartAdd');
  });
  drawCart();
}
const toneNow = id => (here?.id === id ? { t: here.st.tr, c: here.st.capo } : { t: 0, c: 0 });
/** Si la canción abierta ya está en «Mi cancionero», su tono sigue al de la página. */
function cartTone() { const l = cart(), i = here && l.find(x => x.id === here.id); if (i) { Object.assign(i, toneNow(i.id)); setCart(l); } }
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-cart]'); if (!b) return;
  const l = cart(), id = b.dataset.cart, on = l.some(i => i.id === id);
  setCart(on ? l.filter(i => i.id !== id) : [...l, { id, ...toneNow(id) }]); toast(t(on ? 'cartOut' : 'cartIn'));
});
/** Contenido de la ventana: la selección y, al descargar, la pregunta. */
function mountCart(root, badge) {
  let ask = false, fmt = 'pdf', sure = false;
  drawCart = () => {
    const l = cart(), tone = i => { const s = byId.get(i.id); return s.key ? display(transpose(s.key, i.t, prefs.accidental), prefs.notation) + (i.c ? ` · ${t('capo').toLowerCase()} ${i.c}` : '') : t('lyrics'); };
    badge.textContent = l.length || ''; badge.hidden = !l.length; if (!l.length) ask = false;
    root.innerHTML = `<h2>${t('cart')}</h2>` + (!l.length ? `<p class="c-no">${t('cartEmpty')}</p><a class="btn pri" href="#/canciones">${t('songs')}</a>` : ask ? `<p class="c-q" id="c-q">${t('cartAsk')}</p>
      <div class="seg" role="group" aria-label="${t('format')}">${[['pdf', 'PDF'], ['docx', 'Word']].map(([k, n]) => `<button data-fmt="${k}" aria-pressed="${fmt === k}">${n}</button>`).join('')}</div>
      <button class="btn pri" data-go="chords">${t('cartBoth')}</button><button class="btn pri" data-go="lyrics">${t('cartOnly')}</button><p class="c-st" role="status"></p><button class="txt" data-back>${t('goBack')}</button>`
      : `<label class="c-n">${t('cartName')}<input maxlength="80" value="${esc(store.get('cartName', ''))}" placeholder="${t('cartTitle')}"></label>
      <p class="c-c"><span>${t('count', l.length)}</span><button class="txt" data-az>${t('sortAz')}</button></p>
      <ol class="c-l">${l.map((i, n) => { const s = byId.get(i.id), h = new URLSearchParams(); if (i.t) h.set('t', i.t); if (i.c) h.set('c', i.c); return `<li><a href="#/c/${i.id}${h.size ? '?' + h : ''}"><b>${esc(s.title)}</b><small>${esc(tone(i))}</small></a><button data-m="${n},-1" ${n ? '' : 'disabled'} aria-label="${t('up')}: ${esc(s.title)}">↑</button><button data-m="${n},1" ${n < l.length - 1 ? '' : 'disabled'} aria-label="${t('down')}: ${esc(s.title)}">↓</button><button data-x="${n}" aria-label="${t('del')}: ${esc(s.title)}">×</button></li>`; }).join('')}</ol>
      <button class="btn pri" data-ask>${t('download')}</button><button class="txt" data-clear>${t(sure ? 'confirmDel' : 'cartClear')}</button>`);
    const on = (q, f) => $$(q, root).forEach(b => b.onclick = () => { if (q !== '[data-clear]') sure = false; f(b); });
    on('[data-ask]', () => { ask = true; drawCart(); $('[data-go]', root).focus(); });
    on('[data-back]', () => { ask = false; drawCart(); $('[data-ask]', root).focus(); });
    on('[data-fmt]', b => { fmt = b.dataset.fmt; drawCart(); $(`[data-fmt="${fmt}"]`, root).focus(); });
    on('[data-az]', () => setCart(cart().sort((a, b) => byId.get(a.id).sort.localeCompare(byId.get(b.id).sort, 'es'))));
    on('[data-clear]', () => { if (sure) { sure = false; setCart([]); } else { sure = true; drawCart(); } $('[data-clear]', root)?.focus(); });
    on('[data-m]', b => { const [n, d] = b.dataset.m.split(',').map(Number), x = cart(); [x[n], x[n + d]] = [x[n + d], x[n]]; setCart(x); ($(`[data-m="${n + d},${d}"]:not(:disabled)`, root) || $(`[data-m="${n + d},${-d}"]`, root)).focus(); });
    on('[data-x]', b => { const n = +b.dataset.x; setCart(cart().filter((_, k) => k !== n)); ($(`[data-x="${n}"]`, root) || $('[data-ask]', root) || $('a', root)).focus(); });
    on('[data-go]', b => busy(b, () => cartFile(b.dataset.go, fmt, (n, all) => { const p = $('.c-st', root); if (p) p.textContent = t('cartWait', n, all); })).then(() => { const p = $('.c-st', root); if (p) p.textContent = ''; }));
    const inp = $('input', root); if (inp) inp.oninput = () => store.set('cartName', inp.value.trim());
  };
  drawCart();
}
async function cartFile(kind, ext, tell) {
  const l = cart(), chords = kind === 'chords', m = await import('./hoja.js?v=21'), items = []; await m.setup(asset);
  let next = 0, done = 0; tell(0, l.length);
  // De seis en seis, para no pedir todas las hojas a la vez.
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < l.length) {
      const n = next++, i = l[n], s = byId.get(i.id), cho = await sheetText(s, kind);
      items[n] = { s, cho: chords ? m.mapChords(cho, c => transpose(c, i.t - i.c, prefs.accidental)) : m.onlyLyrics(cho), key: chords && s.key ? transpose(s.key, i.t, prefs.accidental) : '', capo: chords ? i.c : 0 };
      tell(++done, l.length);
    }
  }));
  const title = store.get('cartName', '') || t('cartTitle'), o = { title, notation: prefs.notation, lang: getLang() === 'pt' ? 'pt' : 'es', text: { index: t('index'), mode: t(chords ? 'cartBoth' : 'cartOnly'), count: t('count', l.length) } };
  const name = title.replace(/[\\/:*?"<>|]/g, '') + (chords ? '' : ` - ${t('cartOnly')}`) + '.' + ext;
  saveAs(ext === 'pdf' ? new Blob([(await m.makeBook(items, o)).bytes], { type: 'application/pdf' }) : await m.makeBookDocx(items, o, asset), name);
}

/* ---------- Canción ---------- */
const dl = id => `https://drive.google.com/uc?export=download&id=${id}`;
const drive = id => `https://drive.google.com/file/d/${id}/`;
async function song(main, id, qs) {
  const s = byId.get(id);
  if (!s) { main.innerHTML = `<div class="wrap"><p class="empty">${t('notFound')} <a href="#/canciones">${t('songs')}</a></p></div>`; return; }
  document.title = `${s.title} · ${t('book')} MarCha`;
  store.set('recent', [id, ...store.get('recent', []).filter(x => x !== id)].slice(0, 12));
  let alive = true; leaveView = () => { alive = false; };
  main.innerHTML = `<div class="wrap"><p class="empty">${t('loading')}</p></div>`;
  const [fChords, fLyrics, fAudio] = await Promise.all(['chords', 'lyrics', 'audio'].map(k => localFile(s, k)));
  if (!alive) return;
  const text = s.prog || fLyrics; // con acordes, o solo la letra
  const full = !!(DRIVE_API_KEY || fChords || fLyrics), view = { sheet: fChords || (!s.prog && fLyrics) || (s.chords && drive(s.chords) + 'preview'), lyrics: fLyrics || (s.lyrics && drive(s.lyrics) + 'preview') };
  const st = { tr: ((parseInt(qs.get('t')) || 0) % 12), capo: Math.min(9, Math.max(0, parseInt(qs.get('c')) || 0)), tab: qs.get('r') && s.prog ? 'practice' : 'chords', blocks: null, local: false, note: '' };
  const yt = /youtube\.com\/watch\?v=([\w-]{11})/.exec(s.listen || '')?.[1];
  const lctx = listContext(qs, id);
  here = { id, st };

  main.innerHTML = `<article class="wrap sheet">
    ${lctx.html}
    <header class="s-head"><div><h1>${esc(s.title)}</h1><p>${esc([s.artist, s.album].filter(Boolean).join(' · '))}${s.year ? ` · ${t('hino')} ${s.year}` : ''}</p></div>
    ${s.vers.length > 1 ? `<div class="seg vers" role="group" aria-label="${t('songLang')}">${s.vers.map(v => `<button data-v="${v.id}" lang="${v.lang}" title="${esc(v.title)}" aria-pressed="${v === s}">${LNAME[v.lang]}</button>`).join('')}</div>` : ''}
    <div class="acts">${text ? cartBtn(s, true) : ''}<button class="sq" id="fav">${mark('star')}</button><button class="sq" id="addl" aria-label="${t('addList')}" title="${t('addList')}">${icon('list')}</button><button class="sq" id="share" aria-label="${t('share')}" title="${t('share')}">${icon('share')}</button>${text ? `<button class="sq" id="print" aria-label="${t('print')}" title="${t('print')}">${icon('print')}</button><button class="sq" id="slides" hidden aria-label="${t('slides')}" title="${t('slides')}">${icon('slides')}</button>` : ''}</div></header>
    ${s.audio ? `<section class="player">${fAudio ? `<audio controls preload="metadata" src="${fAudio}"></audio>` : s.wma ? `<p>${t('wma')}</p><p><a class="btn pri" href="https://drive.google.com/uc?export=download&id=${s.audio}" target="_blank" rel="noopener">${t('dlAudio')}</a></p>` : `<iframe src="${drive(s.audio)}preview" title="${t('audio')}: ${esc(s.title)}" allow="autoplay" loading="lazy"></iframe>`}</section>` : s.listen && !yt ? `<section class="player"><audio controls preload="metadata" src="${esc(s.listen)}"></audio></section>` : ''}
    ${text ? `${s.prog ? `<div class="seg tabs" role="group">${['chords', 'practice', 'lyrics'].filter(k => k !== 'lyrics' || view.lyrics).map(k => `<button data-tab="${k}">${t(k === 'chords' ? 'both' : k)}</button>`).join('')}</div>` : ''}
    <section class="dls" aria-label="${t('download')}"><h2>${t('download')}</h2>${[s.prog && 'chords', 'lyrics'].filter(Boolean).map(k => `<p role="group" aria-label="${t(k === 'chords' ? 'dlChords' : 'lyrics')}"><span>${t(k === 'chords' ? 'dlChords' : 'lyrics')}</span><button class="btn" data-dl="${k}-pdf">PDF</button><button class="btn" data-dl="${k}-docx">Word</button></p>`).join('')}${s.prog ? '<small id="dl-t"></small>' : ''}</section>
    <div id="bar"></div><div class="cols ${yt ? 'hasv' : ''}"><div id="body"></div><div class="rail">${yt ? `<section class="video" aria-label="${t('video')}"><iframe src="https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1" title="${t('video')}: ${esc(s.title)}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><p><a href="${esc(s.listen)}" target="_blank" rel="noopener">${t('openYt')}</a></p></section>` : ''}<aside id="side"></aside></div></div>` : `<p class="empty">${t('onlyAudio')}</p>`}</article>`;

  const favBtn = () => { const on = store.get('favs', []).includes(id), b = $('#fav'); b.setAttribute('aria-pressed', on); b.title = on ? t('unfav') : t('fav'); b.setAttribute('aria-label', t('fav')); };
  $('#fav').onclick = () => { const f = store.get('favs', []); store.set('favs', f.includes(id) ? f.filter(x => x !== id) : [...f, id]); favBtn(); };
  favBtn();
  $('#addl').onclick = () => addToList(id, () => st.tr);
  $('#share').onclick = () => share(link(), s.title);
  const link = () => { const p = new URLSearchParams(); if (st.tr) p.set('t', st.tr); if (st.capo) p.set('c', st.capo); return location.href.split('#')[0] + `#/c/${id}` + (p.size ? '?' + p : ''); };
  $$('[data-v]').forEach(b => b.onclick = () => { if (b.dataset.v !== id) location.replace('#/c/' + b.dataset.v + (lctx.param ? '?' + lctx.param : '')); });
  if (!text) return;
  // Descargas e impresión: la hoja sale con el tono, la cejilla y la notación que haya en la página.
  const changed = () => !!(s.prog && (st.tr || st.capo || prefs.notation !== 'solfa' || prefs.accidental !== 'auto'));
  const realKey = () => s.key ? transpose(s.key, st.tr, prefs.accidental) : '';
  const tag = () => [st.tr && display(realKey(), prefs.notation).replace('♯', '#').replace('♭', 'b'), st.capo && `${t('capo')} ${st.capo}`].filter(Boolean).map(x => ` - ${x}`).join('');
  async function sheetFile(kind, ext) {
    const chords = kind === 'chords', stat = chords ? fChords : fLyrics, name = s.title.replace(/[\\/:*?"<>|]/g, '') + (chords ? tag() : ` - ${t('lyrics')}`);
    const local = store.get('sheet.' + id, null);
    if (ext === 'pdf' && stat && !local && !(chords && changed())) { const r = await fetch(stat); if (r.ok) return [await r.blob(), name + '.pdf']; }
    const m = await import('./hoja.js?v=21');
    let cho = await sheetText(s, kind);
    cho = chords ? m.mapChords(cho, shape) : m.onlyLyrics(cho);
    await m.setup(asset);
    const o = chords ? { notation: prefs.notation, key: realKey(), capo: st.capo } : {};
    return ext === 'pdf' ? [new Blob([(await m.makePdf(s, cho, o)).bytes], { type: 'application/pdf' }), name + '.pdf'] : [await m.makeDocx(s, cho, o, asset), name + '.docx'];
  }
  $$('[data-dl]').forEach(b => b.onclick = () => busy(b, async () => saveAs(...await sheetFile(...b.dataset.dl.split('-')))));
  $('#print').onclick = e => {
    // En móvil y tableta la hoja se abre en otra pestaña, que tiene su propio botón de imprimir.
    const tab = matchMedia('(pointer: coarse)').matches ? window.open('', '_blank') : null;
    busy(e.currentTarget, async () => {
      try {
        const url = URL.createObjectURL((await sheetFile(s.prog && st.tab !== 'lyrics' ? 'chords' : 'lyrics', 'pdf'))[0]);
        if (tab) { tab.location = url; return; }
        $('#pf')?.remove(); const f = document.createElement('iframe'); f.id = 'pf'; f.title = t('print'); f.src = url;
        f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { window.open(url, '_blank'); } };
        document.body.append(f);
      } catch (x) { tab?.close(); throw x; }
    });
  };
  $('#slides').onclick = () => slides(st.blocks, s.title);

  // Los acordes que se muestran ya descuentan la cejilla: son las posturas que hay que hacer.
  const shape = c => transpose(c, st.tr - st.capo, prefs.accidental);
  const show = c => display(shape(c), prefs.notation);
  const used = () => st.blocks ? chordsIn(st.blocks) : s.used;

  function bar() {
    const key = s.key ? transpose(s.key, st.tr, prefs.accidental) : '';
    $('#bar').className = 'bar'; $('#bar').hidden = !['chords', 'practice'].includes(st.tab); $('#bar').classList.toggle('mini', st.tab === 'practice');
    $('#bar').innerHTML = `
      ${s.prog ? `<div class="ctl tone"><span>${t('tone')}</span><div><button data-a="down" aria-label="${t('tone')} −½">−</button><output>${esc(display(key, prefs.notation))}<small>${st.tr ? (st.tr > 0 ? '+' : '−') + Math.abs(st.tr) / 2 : ''}</small></output><button data-a="up" aria-label="${t('tone')} +½">+</button>${st.tr ? `<button class="wide" data-a="reset">${t('original')}</button>` : ''}</div></div>
      <div class="ctl"><span>${t('capo')}</span><div><select id="capo" aria-label="${t('capo')}">${[...Array(10).keys()].map(i => `<option value="${i}" ${i === st.capo ? 'selected' : ''}>${i || t('noCapo')}</option>`).join('')}</select><button class="wide" data-a="easy" title="${t('easyT')}">${t('easy')}</button></div></div>
      <label class="ctl"><span>${t('notation')}</span><select id="nota"><option value="solfa">Do Re Mi</option><option value="alpha">C D E</option><option value="hide">${t('hide')}</option></select></label>
      <label class="ctl"><span>♯ / ♭</span><select id="acc"><option value="auto">Auto</option><option value="#">♯</option><option value="b">♭</option></select></label>` : ''}
      <div class="ctl txtc"><span>${t('text')}</span><div><button data-a="small" aria-label="${t('text')} −">A−</button><button data-a="big" aria-label="${t('text')} +">A+</button><button class="cl" data-a="cols" aria-label="${t('columns')}" title="${t('columns')}" aria-pressed="${prefs.cols === 2}">▥</button></div></div>
      <div class="ctl txtc"><span>${t('scroll')}</span><div><button class="wide" data-a="scroll" aria-pressed="${!!scrollTimer}">${scrollTimer ? t('stop') : t('start')}</button><input id="spd" type="range" min="1" max="10" value="${prefs.speed}" aria-label="${t('speed')}"></div></div>`;
    if (s.prog) { $('#nota').value = prefs.hide ? 'hide' : prefs.notation; $('#acc').value = prefs.accidental; }
    const act = { down: () => st.tr = (st.tr - 1) % 12, up: () => st.tr = (st.tr + 1) % 12, reset: () => st.tr = 0, small: () => prefs.size = Math.max(.7, prefs.size - .1), big: () => prefs.size = Math.min(2, prefs.size + .1), cols: () => prefs.cols = prefs.cols === 2 ? 1 : 2, scroll: toggleScroll, easy: () => { st.capo = easyCapo(used(), st.tr); toast(t('easyIs', st.capo)); } };
    $$('[data-a]', $('#bar')).forEach(b => b.onclick = () => { const a = b.dataset.a; act[a](); savePrefs(); cartTone(); history.replaceState(null, '', withList(link())); draw(); $(`[data-a="${a}"]`)?.focus({ preventScroll: true }); });
    $('#spd').oninput = e => { prefs.speed = +e.target.value; savePrefs(); };
    if (!s.prog) return;
    $('#capo').onchange = e => { st.capo = +e.target.value; cartTone(); history.replaceState(null, '', withList(link())); draw(); $('#capo').focus({ preventScroll: true }); };
    $('#nota').onchange = e => { prefs.hide = e.target.value === 'hide'; if (!prefs.hide) prefs.notation = e.target.value; savePrefs(); draw(); $('#nota').focus({ preventScroll: true }); };
    $('#acc').onchange = e => { prefs.accidental = e.target.value; savePrefs(); draw(); $('#acc').focus({ preventScroll: true }); };
  }
  const withList = u => (lctx.param ? u + (u.includes('?') ? '&' : '?') + lctx.param : u);

  function body() {
    const b = $('#body');
    b.style.setProperty('--fs', prefs.size); b.className = prefs.cols === 2 && st.tab === 'chords' ? 'two' : '';
    if (st.tab === 'practice') {
      const fromLink = decodeTaps(qs.get('r'));
      mountPlay(b, { prog: s.prog, show, sound: c => transpose(c, st.tr), diagram: c => diagram(shape(c), prefs.instrument), state: prefs, saveState: savePrefs,
        saved: st.taps ??= fromLink.length ? fromLink : decodeTaps(store.get('taps.' + id, '')), onTaps: d => { st.taps = d; store.set('taps.' + id, encodeTaps(d)); },
        share: r => share(link() + (link().includes('?') ? '&' : '?') + 'r=' + r, s.title) });
      return;
    }
    const pdf = (k, file) => `<iframe class="pdf" src="${view[k]}" title="${esc(s.title)}"></iframe><p><a href="${file || view[k].replace(/preview$/, 'view')}" target="_blank" rel="noopener">${t(file ? 'openPdf' : 'openDrive')}</a></p>`;
    if (st.tab === 'lyrics') { b.innerHTML = pdf('lyrics', fLyrics); return; }
    if (st.blocks) {
      b.innerHTML = `<div class="lyr ${prefs.hide ? 'nochords' : ''}">` + st.blocks.map(k => `<div class="blk ${k.chorus ? 'cho' : ''}">${k.lines.map(l => l.comment ? `<p class="cm">${esc(l.comment)}</p>` : `<p class="${l.parts.some(p => p.chord) ? 'has' : ''}">${lineHtml(l.parts, show)}</p>`).join('')}</div>`).join('') + '</div>' + (st.local ? `<p class="saved">${t('imported')}. <button class="txt" id="rm">${t('remove')}</button></p>` : '');
      const r = $('#rm'); if (r) r.onclick = () => { localStorage.removeItem('cm.sheet.' + id); st.blocks = null; st.local = false; draw(); };
      return;
    }
    // Sin el texto de la letra: la hoja original, y encima los acordes ya cambiados si se mueve el tono o la cejilla.
    const count = {}, moved = st.tr || st.capo;
    const prog = () => `<div class="prog">` + s.prog.map(k => `<section class="blk ${k.t === 'refrao' ? 'cho' : ''}"><h2>${t(k.t)}${k.t === 'estrofe' && (count.e = (count.e || 0) + 1) ? ' ' + count.e : ''}</h2>${k.l.map(l => `<p>${l.split(' ').map(x => { const m = /^(\(?)(.*?)(\)?)$/.exec(x); return isChord(m[2]) ? `<b>${esc(m[1] + show(m[2]) + m[3])}</b>` : `<i>${esc(x)}</i>`; }).join(' ')}</p>`).join('')}</section>`).join('') + '</div>';
    // La hoja se conserva entre cambios de tono para no volver a cargarla.
    if (!$('.orig', b)) b.innerHTML = `<div class="moved"></div><div class="orig"><h2></h2>${pdf('sheet', fChords)}</div>`;
    $('.moved', b).innerHTML = (st.note ? `<p class="note">${esc(st.note)}</p>` : '') + (moved ? `<h2>${t('nowIn')}</h2>${prog()}` : '');
    $('.orig h2', b).textContent = moved ? t('origSheet') : ''; $('.orig', b).hidden = st.note === t('loading');
  }

  function side() {
    const a = $('#side'); a.hidden = !s.prog || st.tab !== 'chords' || prefs.hide;
    if (!s.prog) return;
    a.innerHTML = `<div class="sd-h"><h2>${t('chordsUsed')}</h2><select id="inst" aria-label="${t('instrument')}">${['guitar', 'uke', 'piano'].map(i => `<option value="${i}" ${prefs.instrument === i ? 'selected' : ''}>${t(i)}</option>`).join('')}</select></div>
      <ul class="dgs">${[...new Set(used().map(shape))].map(c => `<li><b>${esc(display(c, prefs.notation))}</b>${diagram(c, prefs.instrument)}</li>`).join('')}</ul>`;
    $('#inst').onchange = e => { prefs.instrument = e.target.value; savePrefs(); side(); $('#inst').focus(); };
  }
  function draw() {
    stopPlay();
    if (!main.contains($('#body'))) return;
    $$('[data-tab]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.tab === st.tab); b.onclick = () => { if (st.tab !== b.dataset.tab) { st.tab = b.dataset.tab; stopScroll(); draw(); } }; });
    $('#slides').hidden = !st.blocks;
    bar(); body(); side();
    const d = $('#dl-t'); if (d) d.textContent = t('dlIn', [display(realKey(), prefs.notation), st.capo && `${t('capo').toLowerCase()} ${st.capo}`].filter(Boolean).join(', '));
  }
  function toggleScroll() {
    if (scrollTimer) return stopScroll();
    let last = performance.now(), acc = 0;
    const step = now => {
      acc += (now - last) / 1000 * (6 + prefs.speed * 7); last = now;
      if (acc >= 1) { scrollBy(0, Math.floor(acc)); acc %= 1; }
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) { stopScroll(); bar(); return; }
      scrollTimer = requestAnimationFrame(step);
    };
    scrollTimer = requestAnimationFrame(step);
  }
  // El vídeo se queda fijo justo debajo de la barra de tono al bajar por la letra.
  if (yt) new ResizeObserver(() => { const b = $('#bar'); if (b) $('.cols').style.setProperty('--bar', (getComputedStyle(b).position === 'sticky' ? b.offsetHeight : 0) + 'px'); }).observe($('#bar'));
  draw();
  const local = store.get('sheet.' + id, null);
  if (local || full) {
    if (!local) { st.note = t('loading'); draw(); }
    getSheet(s, fChords || (!s.prog && fLyrics)).then(r => { if (r) { st.blocks = parseChordPro(r.text); st.local = !!r.local; } st.note = ''; }).catch(() => { st.note = t('driveFail'); }).finally(() => alive && draw());
  }
}
function stopScroll() { cancelAnimationFrame(scrollTimer); scrollTimer = null; }

async function share(url, title) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url }); } catch { /* cancelado */ } return; }
  try { await navigator.clipboard.writeText(url); toast(t('copied')); } catch { prompt(t('share'), url); }
}

/* ---------- Diapositivas (solo letra) ---------- */
function slides(blocks, title) {
  const pages = [];
  for (const b of blocks) { const l = b.lines.filter(x => x.parts).map(x => x.parts.map(p => p.text).join('').trim()).filter(x => x && !x.split(/\s+/).every(isChord)); for (let i = 0; i < l.length; i += 6) pages.push({ l: l.slice(i, i + 6), c: b.chorus }); }
  if (!pages.length) return;
  let i = 0;
  const d = document.createElement('dialog'); d.className = 'slides'; d.setAttribute('aria-label', title);
  const draw = () => {
    d.innerHTML = `<div class="${pages[i].c ? 'cho' : ''}">${pages[i].l.map(x => `<p>${esc(x)}</p>`).join('')}</div><footer><span>${esc(title)}</span><button data-p aria-label="${t('prev')}">←</button><span>${i + 1} / ${pages.length}</span><button data-n aria-label="${t('next')}">→</button><button data-x>${t('close')}</button></footer>`;
    $('[data-p]', d).onclick = () => go(-1); $('[data-n]', d).onclick = () => go(1); $('[data-x]', d).onclick = () => d.close();
  };
  const go = n => { i = Math.min(pages.length - 1, Math.max(0, i + n)); draw(); };
  d.onkeydown = e => { if (['ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && e.target.tagName !== 'BUTTON')) { e.preventDefault(); go(1); } if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(-1); } };
  d.onclose = () => { if (document.fullscreenElement) document.exitFullscreen(); d.remove(); };
  draw(); document.body.append(d); d.showModal(); d.requestFullscreen?.().catch(() => {});
}

/* ---------- Listas ---------- */
const lists = () => store.get('lists', []);
const saveLists = l => store.set('lists', l);
const enc = l => new URLSearchParams({ n: l.name, c: l.items.map(i => i.id + (i.t ? '.' + i.t : '')).join(',') }).toString();
const dec = p => ({ name: (p.get('n') || t('shared')).slice(0, 80), items: (p.get('c') || '').split(',').map(x => { const [id, tr] = x.split('.'); return { id, t: parseInt(tr) || 0 }; }).filter(x => byId.has(x.id)) });
const itemHref = (it, lid, n) => `#/c/${it.id}?${it.t ? `t=${it.t}&` : ''}l=${lid}&i=${n}`;

function listContext(qs, id) {
  const l = lists().find(x => x.id === qs.get('l')), i = parseInt(qs.get('i'));
  if (!l || l.items[i]?.id !== id) return { html: '', param: '' };
  const a = (n, k) => l.items[n] ? `<a href="${itemHref(l.items[n], l.id, n)}">${t(k)}</a>` : `<span>${t(k)}</span>`;
  return { param: `l=${l.id}&i=${i}`, html: `<nav class="lnav">${a(i - 1, 'prev')}<a class="ln" href="#/lista/${l.id}">${esc(l.name)} · ${i + 1}/${l.items.length}</a>${a(i + 1, 'next')}</nav>` };
}
function addToList(id, tr) {
  const d = document.createElement('dialog'); d.className = 'dlg';
  d.innerHTML = `<h2>${t('addList')}</h2><ul>${lists().map(l => `<li><button data-id="${l.id}">${esc(l.name)} <small>${l.items.length}</small></button></li>`).join('')}</ul><form><label>${t('newList')}<input name="n" maxlength="80" placeholder="${t('listName')}" required></label><button class="btn pri">${t('create')}</button></form><button class="txt" data-x>${t('close')}</button>`;
  const put = l => { l.items.push({ id, t: tr() }); return l.name; };
  $$('[data-id]', d).forEach(b => b.onclick = () => { const all = lists(), n = put(all.find(l => l.id === b.dataset.id)); saveLists(all); d.close(); toast(t('added', n)); });
  $('form', d).onsubmit = e => { e.preventDefault(); const l = { id: Date.now().toString(36), name: e.target.n.value.trim() || t('newList'), items: [] }; const n = put(l); saveLists([...lists(), l]); d.close(); toast(t('added', n)); };
  $('[data-x]', d).onclick = () => d.close(); d.onclose = () => d.remove();
  document.body.append(d); d.showModal();
}
function listsView(main) {
  const l = lists();
  main.innerHTML = `<div class="wrap"><h1 class="page">${t('lists')}</h1>${l.length ? `<ul class="songs">${l.map(x => `<li><a class="song" href="#/lista/${x.id}"><span class="s-t">${esc(x.name)}</span><span class="s-a">${t('count', x.items.length)}</span></a></li>`).join('')}</ul>` : `<p class="empty">${t('emptyLists')}</p>`}
    <form class="inline"><label for="ln">${t('newList')}</label><input id="ln" name="n" maxlength="80" placeholder="${t('listName')}" required><button class="btn pri">${t('create')}</button></form></div>`;
  $('form', main).onsubmit = e => { e.preventDefault(); const n = { id: Date.now().toString(36), name: e.target.n.value.trim() || t('newList'), items: [] }; saveLists([...lists(), n]); location.hash = '#/lista/' + n.id; };
}
function listView(main, id, qs) {
  const isShared = id === 'compartida', all = lists(), l = isShared ? dec(qs) : all.find(x => x.id === id);
  if (!l) { location.replace('#/listas'); return; }
  const draw = () => {
    main.innerHTML = `<div class="wrap"><p class="crumb"><a href="#/listas">${t('lists')}</a></p><header class="s-head"><h1>${esc(l.name)}</h1><div class="acts">${isShared ? `<button class="btn pri" id="sv">${t('saveList')}</button>` : `<button class="btn" id="tc">${t('listCart')}</button><button class="btn" id="sh">${t('share')}</button><button class="btn" id="rn">${t('rename')}</button><button class="btn" id="dl">${t('del')}</button>`}</div></header>
    ${l.items.length ? `<ol class="setl">${l.items.map((it, n) => { const s = byId.get(it.id); return s ? `<li><a href="${isShared ? `#/c/${it.id}${it.t ? `?t=${it.t}` : ''}` : itemHref(it, l.id, n)}"><span class="s-t">${esc(s.title)}</span><span class="s-a">${esc(s.artist)}${s.key ? ` · ${esc(display(transpose(s.key, it.t), prefs.notation))}` : ''}</span></a>${isShared ? '' : `<span class="mv"><button data-u="${n}" ${n ? '' : 'disabled'} aria-label="${t('up')}: ${esc(s.title)}">↑</button><button data-d="${n}" ${n < l.items.length - 1 ? '' : 'disabled'} aria-label="${t('down')}: ${esc(s.title)}">↓</button><button data-r="${n}" aria-label="${t('del')}: ${esc(s.title)}">×</button></span>`}</li>` : ''; }).join('')}</ol>` : `<p class="empty">${t('emptyList')} <a href="#/canciones">${t('songs')}</a></p>`}</div>`;
    if (isShared) { $('#sv').onclick = () => { const n = { ...l, id: Date.now().toString(36) }; saveLists([...lists(), n]); toast(t('saved')); location.hash = '#/lista/' + n.id; }; return; }
    const swap = (a, b) => { [l.items[a], l.items[b]] = [l.items[b], l.items[a]]; saveLists(all); draw(); };
    $$('[data-u]').forEach(b => b.onclick = () => swap(+b.dataset.u, +b.dataset.u - 1));
    $$('[data-d]').forEach(b => b.onclick = () => swap(+b.dataset.d, +b.dataset.d + 1));
    $$('[data-r]').forEach(b => b.onclick = () => { l.items.splice(+b.dataset.r, 1); saveLists(all); draw(); });
    $('#tc').onclick = () => { const c = cart(), add = l.items.filter(i => byId.has(i.id) && hasText(byId.get(i.id)) && !c.some(x => x.id === i.id)); setCart([...c, ...add.map(i => ({ id: i.id, t: i.t || 0, c: 0 }))]); toast(t('cartMany', add.length)); };
    $('#sh').onclick = () => share(location.href.split('#')[0] + '#/lista/compartida?' + enc(l), l.name);
    $('#rn').onclick = () => { const h = $('h1', main); h.innerHTML = `<input value="${esc(l.name)}" maxlength="80" aria-label="${t('listName')}">`; const i = $('input', h); i.focus(); i.onkeydown = e => { if (e.key === 'Enter') i.blur(); }; i.onblur = () => { l.name = i.value.trim() || l.name; saveLists(all); draw(); }; };
    $('#dl').onclick = e => { if (e.target.dataset.sure) { saveLists(all.filter(x => x !== l)); location.hash = '#/listas'; } else { e.target.dataset.sure = 1; e.target.textContent = t('confirmDel'); } };
  };
  draw();
}

/* ---------- Herramientas ---------- */
const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], QUALS = ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2'];
const TOOLS = {
  tuner: () => `<h2>${t('tuner')}</h2><div id="tn-dial" class="dial"><i></i></div><p class="big" id="tn-note">–</p><p id="tn-msg" role="status">${t('tunerHelp')}</p><button class="btn pri" id="tn-btn">${t('start')}</button>`,
  metro: () => `<h2>${t('metro')}</h2><p class="tempo"><output class="big" id="mt-out">90</output><span>${t('bpm')}</span></p><input id="mt-bpm" type="range" min="40" max="208" value="90" aria-label="${t('bpm')}"><div class="beats"><span id="mt-dots" class="dots"></span><label>${t('beats')} <select id="mt-beats"><option>2</option><option>3</option><option selected>4</option><option>6</option></select></label></div><button class="btn pri" id="mt-btn">${t('start')}</button>`,
  dict: () => `<h2>${t('dict')}</h2><div class="d-in"><h3>${t('root')}</h3><div class="pick" id="d-r" role="group" aria-label="${t('root')}"></div><h3>${t('type')}</h3><div class="pick" id="d-q" role="group" aria-label="${t('type')}"></div></div><div class="d-out"><p class="big" id="d-n" role="status"></p><ul class="dgs" id="d-o"></ul></div>`,
};
const toolHtml = () => Object.entries(TOOLS).map(([k, f]) => `<section class="t-${k}" data-tool="${k}">${f()}</section>`).join('');
let stopTools = [], closeDock = () => {};
/** Activa las tres herramientas dentro de «root» y devuelve sus mandos. */
function wireTools(root, onMetro) {
  const dc = { r: 'C', q: '' };
  const draw = () => {
    $('#d-r', root).innerHTML = ROOTS.map(r => `<button aria-pressed="${r === dc.r}" data-r="${r}">${display(r, prefs.notation)}</button>`).join('');
    $('#d-q', root).innerHTML = QUALS.map(q => `<button aria-pressed="${q === dc.q}" data-q="${q}">${q || 'M'}</button>`).join('');
    const c = dc.r + dc.q; $('#d-n', root).textContent = display(c, prefs.notation);
    $('#d-o', root).innerHTML = ['guitar', 'uke', 'piano'].map(i => `<li><b>${t(i)}</b>${diagram(c, i)}</li>`).join('');
    for (const k of ['r', 'q']) $$(`[data-${k}]`, root).forEach(b => b.onclick = () => { dc[k] = b.dataset[k]; draw(); $(`[data-${k}="${dc[k]}"]`, root).focus(); });
  };
  draw();
  const m = mountTools(root, () => prefs.notation, onMetro); stopTools.push(m.stop);
  return { ...m, draw };
}
function tools(main) {
  main.innerHTML = `<div class="wrap"><h1 class="page">${t('tools')}</h1><div class="tools">${toolHtml()}</div></div>`;
  wireTools(main);
}
// Botones fijos a la derecha: cada uno abre su herramienta en una ventana que entra desde el lateral.
function dock() {
  const d = $('#dock'); let open = '';
  d.innerHTML = `<div class="pane-box"><aside class="pane" id="pane" role="dialog" aria-label="${t('tools')}" inert><button class="sq" id="pane-x" aria-label="${t('close')}" title="${t('close')}">${icon('close')}</button>${toolHtml()}<section class="t-cart" data-tool="cart"></section></aside></div>
  <div class="dock" role="group" aria-label="${t('tools')}">${[...Object.keys(TOOLS), 'cart'].map(k => `<button data-open="${k}" aria-label="${t(k)}" title="${t(k)}" aria-controls="pane" aria-expanded="false">${icon(k)}<span>${t(k === 'dict' ? 'chordsTab' : k)}</span>${k === 'cart' ? '<i class="n" hidden></i>' : ''}</button>`).join('')}</div>`;
  const pane = $('#pane'), btn = k => $(`[data-open="${k}"]`, d);
  const w = wireTools(pane, on => btn('metro').classList.toggle('live', on));
  const show = k => {
    if (k !== 'tuner') w.stopTuner();
    const back = open; open = k;
    $$('[data-open]', d).forEach(b => b.setAttribute('aria-expanded', b.dataset.open === k));
    pane.classList.toggle('on', !!k); pane.inert = !k;
    if (!k) { if (pane.contains(document.activeElement) || document.activeElement === document.body) btn(back)?.focus({ preventScroll: true }); return; }
    $$('[data-tool]', pane).forEach(s => s.hidden = s.dataset.tool !== k);
    pane.setAttribute('aria-label', t(k)); pane.scrollTop = 0;
    if (k === 'dict') w.draw();
    $('#pane-x').focus({ preventScroll: true });
  };
  mountCart($('.t-cart', pane), $('.n', d));
  closeDock = () => { if (open) show(''); };
  $$('[data-open]', d).forEach(b => b.onclick = () => show(open === b.dataset.open ? '' : b.dataset.open));
  $('#pane-x').onclick = closeDock;
}
// En captura, porque el diccionario vuelve a dibujar sus botones al pulsarlos.
addEventListener('click', e => { if (e.isTrusted && !e.target.closest?.('#dock')) closeDock(); }, true);
addEventListener('keydown', e => { if (e.key === 'Escape') closeDock(); });
addEventListener('blur', () => { if (document.activeElement?.tagName === 'IFRAME') closeDock(); });

/* ---------- Rutas ---------- */
function render() {
  here = null; stopScroll(); stopTools.forEach(f => f()); stopTools = []; stopPlay(); leaveView?.(); leaveView = null; $$('dialog').forEach(d => d.close());
  const [path, q = ''] = location.hash.replace(/^#\/?/, '').split('?'), [route, id] = path.split('/'), qs = new URLSearchParams(q), main = $('#main');
  frame(route === 'c' ? 'canciones' : route === 'lista' ? 'listas' : route);
  document.title = 'Cancionero MarCha'; dock();
  ({ canciones: () => index(main, qs), c: () => song(main, decodeURIComponent(id || ''), qs), listas: () => listsView(main), lista: () => listView(main, id, qs), herramientas: () => tools(main), tutorial: () => tutorial(main) }[route] || (() => home(main)))();
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

try {
  songs = await fetch('data/canciones.json').then(r => { if (!r.ok) throw 0; return r.json(); });
  for (const s of songs) {
    const all = (s.prog || []).flatMap(k => k.l.join(' ').split(' ').map(x => x.replace(/[()]/g, '')).filter(isChord));
    s.used = [...new Set(all)]; s.key = guessKey(all); s.find = fold(`${s.title} ${s.artist} ${s.album || ''} ${s.year || ''} ${s.ini || ''}`).replace(/[’´`]/g, "'"); s.sort = fold(s.title).replace(/^[^a-z0-9]+/, '');
    byId.set(s.id, s);
    const g = s.group && groups.find(x => x[0].group === s.group);
    if (g) g.push(s); else groups.push([s]);
  }
  for (const g of groups) { g.sort((a, b) => SLANGS.indexOf(slang(a)) - SLANGS.indexOf(slang(b))); for (const s of g) s.vers = g; }
  render();
} catch (e) { console.error(e); frame(''); $('#main').innerHTML = `<div class="wrap"><p class="empty">${t('loadErr')}</p></div>`; }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
