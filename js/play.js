// Modo «Tocar»: recorre los acordes a tiempo, con metrónomo o con los cambios que marca quien toca.
import { t } from './i18n.js?v=19';
import { expand, notesOf, parseChord } from './music.js?v=19';

const PC = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));

/** Los cambios se guardan como décimas de segundo entre acordes, en base 36: cabe en un enlace. */
export const encodeTaps = d => d.map(x => Math.max(1, Math.round(x * 10)).toString(36)).join('.');
export const decodeTaps = s => (s || '').split('.').map(x => parseInt(x, 36) / 10).filter(x => x > 0 && x < 120);

let stopNow = () => {};
export const stopPlay = () => stopNow();

export function mountPlay(root, { prog, show, sound, diagram, saved, onTaps, state, saveState, share }) {
  stopNow();
  const steps = expand(prog), $ = s => root.querySelector(s);
  let taps = saved, pos = 0, playing = false, rec = null, actx, timer, raf, nextAt, beat, queue = [], tapTimes = [];
  const names = {}; const label = prog.map(k => t(k.t) + (k.t === 'estrofe' ? ' ' + (names.e = (names.e || 0) + 1) : ''));

  root.innerHTML = `<div class="play"><div class="now"><div><p class="p-s" id="p-sec"></p><p class="big" id="p-now" aria-live="off"></p></div><div class="p-d" id="p-dia"></div><div class="p-n"><span>${t('next')}</span><b id="p-next"></b></div></div>
    <div class="p-c"><button class="btn pri" id="p-go"></button><button class="btn" id="p-rec"></button>
    <label class="p-r">${t('tempo')} <output id="p-bo"></output><input type="range" id="p-bpm" min="40" max="200"></label><button class="btn" id="p-tap">${t('tap')}</button>
    <label>${t('perChord')} <select id="p-bc"><option>1</option><option>2</option><option>4</option><option>8</option></select></label>
    <label><input type="checkbox" id="p-snd"> ${t('strum')}</label><label><input type="checkbox" id="p-clk"> ${t('click')}</label><label><input type="checkbox" id="p-loop"> ${t('loop')}</label></div>
    <p class="note" id="p-msg" role="status"></p>
    <div class="grid" id="p-grid">${prog.map((k, si) => `<section class="${k.t === 'refrao' ? 'cho' : ''}"><h2>${esc(label[si])}</h2><div>${steps.map((x, i) => x.sec === si ? `<button data-i="${i}"></button>` : '').join('')}</div></section>`).join('')}</div></div>`;
  const cells = [...root.querySelectorAll('[data-i]')];
  cells.forEach(c => { c.textContent = show(steps[c.dataset.i].c); c.onclick = () => { if (rec) return; const on = playing; halt(); mark(+c.dataset.i, true); if (on) start(); }; });

  function mark(i, still) {
    pos = i; const cur = steps[i];
    cells.forEach((c, n) => c.classList.toggle('on', n === i));
    $('#p-sec').textContent = label[cur.sec]; $('#p-now').textContent = show(cur.c); $('#p-dia').innerHTML = diagram(cur.c);
    $('#p-next').textContent = steps[i + 1] ? show(steps[i + 1].c) : '–';
    if (!still) { const r = cells[i].getBoundingClientRect(); if (r.bottom > innerHeight - 20 || r.top < root.querySelector('.now').getBoundingClientRect().bottom) cells[i].scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }
  const ui = () => {
    $('#p-go').textContent = playing ? t('stop') : t('play'); $('#p-go').disabled = !!rec;
    $('#p-rec').textContent = rec ? t('recDone') : taps.length ? t('recAgain') : t('rec'); $('#p-rec').disabled = playing;
    $('#p-bo').textContent = state.bpm;
    $('#p-msg').innerHTML = rec ? `<button class="btn pri tapb" id="p-hit">${t('hit')} (${rec.length}/${steps.length})</button> ${t('recHelp')}` : taps.length ? `${t('useTaps')} <button class="txt" id="p-sh">${t('shareTaps')}</button> <button class="txt" id="p-cl">${t('clearTaps')}</button>` : t('playHelp');
    if (rec) $('#p-hit').onclick = hit;
    if ($('#p-sh')) { $('#p-sh').onclick = () => share(encodeTaps(taps)); $('#p-cl').onclick = () => { halt(); taps = []; onTaps(taps); ui(); }; }
    root.querySelectorAll('.p-r,#p-tap').forEach(e => e.classList.toggle('off', taps.length > 0));
  };

  const blip = (at, f) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(.25, at); g.gain.exponentialRampToValueAtTime(.001, at + .04); o.connect(g).connect(actx.destination); o.start(at); o.stop(at + .05); return o; };
  let voices = [];
  const strum = (at, chord, dur) => {
    const c = sound(chord), p = parseChord(c); if (!p) return;
    const r = (PC[p.root[0]] + (p.root[1] === '#' ? 1 : p.root[1] === 'b' ? 11 : 0)) % 12, n = notesOf(c) || [r, (r + 7) % 12];
    [36 + r + (r < 4 ? 12 : 0), ...n.map(x => 48 + x), 60 + r].sort((a, b) => a - b).forEach((m, i) => {
      const o = actx.createOscillator(), g = actx.createGain(), s = at + i * .018; o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((m - 69) / 12);
      g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(.11, s + .012); g.gain.exponentialRampToValueAtTime(.0005, s + Math.min(3, Math.max(.4, dur)));
      o.connect(g).connect(actx.destination); o.start(s); o.stop(s + 3.1); voices.push(o); o.onended = () => { voices = voices.filter(v => v !== o); };
    });
  };
  const durOf = i => taps.length ? taps[i] ?? taps.at(-1) : 60 / state.bpm * state.beats;
  const after = i => { const last = i === steps.length - 1 || steps[i + 1].sec !== steps[i].sec; return state.loop && last ? steps.findIndex(x => x.sec === steps[i].sec) : i + 1; };

  function schedule() {
    while (nextAt.i < steps.length && nextAt.t < actx.currentTime + .15) {
      const { i, t: at } = nextAt, d = durOf(i);
      queue.push({ i, at }); if (state.strum) strum(at, steps[i].c, d);
      if (state.click && !taps.length) for (let b = 0; b < state.beats; b++) voices.push(blip(at + b * 60 / state.bpm, b ? 900 : 1400));
      nextAt = { i: after(i), t: at + d };
    }
    if (nextAt.i >= steps.length && !queue.length && actx.currentTime > nextAt.t) { halt(); mark(0, true); }
  }
  function paint() { raf = requestAnimationFrame(paint); while (queue.length && queue[0].at <= actx.currentTime) mark(queue.shift().i); }
  async function start() {
    playing = true; ui();
    actx ||= new AudioContext(); await actx.resume(); if (!playing) return;
    queue = []; nextAt = { i: pos, t: actx.currentTime + .08 }; timer = setInterval(schedule, 40); schedule(); paint();
  }
  function halt() { playing = false; clearInterval(timer); cancelAnimationFrame(raf); queue = []; voices.forEach(v => { try { v.stop(); } catch { /* ya parada */ } }); voices = []; ui(); }

  function hit() {
    rec.push(performance.now() / 1000); mark(rec.length - 1);
    if (rec.length === steps.length) finish(); else { $('#p-hit').textContent = `${t('hit')} (${rec.length}/${steps.length})`; }
  }
  function finish() { const d = rec.slice(1).map((x, i) => x - rec[i]); rec = null; if (d.length) { taps = d; onTaps(taps); } mark(0, true); ui(); }
  const key = e => {
    if (!root.isConnected || document.querySelector('dialog[open]') || e.code !== 'Space' || /^(INPUT|SELECT|TEXTAREA|A)$/.test(e.target.tagName)) return;
    if (rec) { e.preventDefault(); if (!e.repeat) hit(); } else if (e.target.tagName !== 'BUTTON') { e.preventDefault(); playing ? halt() : start(); }
  };
  addEventListener('keydown', key);

  $('#p-go').onclick = () => playing ? halt() : start();
  $('#p-rec').onclick = () => { if (rec) finish(); else { rec = []; mark(0, true); ui(); $('#p-hit').focus(); } };
  $('#p-bpm').value = state.bpm; $('#p-bpm').oninput = e => { state.bpm = +e.target.value; $('#p-bo').textContent = state.bpm; saveState(); };
  $('#p-tap').onclick = () => { const n = performance.now(); tapTimes = tapTimes.filter(x => n - x < 3000).slice(-6); tapTimes.push(n); if (tapTimes.length > 1) { state.bpm = Math.min(200, Math.max(40, Math.round(60000 * (tapTimes.length - 1) / (n - tapTimes[0])))); $('#p-bpm').value = state.bpm; $('#p-bo').textContent = state.bpm; saveState(); } };
  $('#p-bc').value = state.beats; $('#p-bc').onchange = e => { state.beats = +e.target.value; saveState(); };
  for (const [id, k] of [['#p-snd', 'strum'], ['#p-clk', 'click'], ['#p-loop', 'loop']]) { $(id).checked = state[k]; $(id).onchange = e => { state[k] = e.target.checked; saveState(); }; }
  mark(0, true); ui();
  stopNow = () => { halt(); rec = null; removeEventListener('keydown', key); actx?.close(); stopNow = () => {}; };
}
