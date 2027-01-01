// Afinador, metrónomo y diccionario de acordes.
import { t } from './i18n.js?v=11';
import { display } from './music.js?v=11';

const NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];

/** Autocorrelación normalizada: devuelve la frecuencia en Hz o 0 si no hay un tono claro. */
export function detectPitch(buf, rate) {
  let rms = 0;
  for (const v of buf) rms += v * v;
  if (Math.sqrt(rms / buf.length) < 0.008) return 0;
  const min = Math.floor(rate / 1000), max = Math.min(Math.floor(rate / 60), buf.length >> 1), n = buf.length - max;
  const c = new Float32Array(max + 1);
  for (let lag = min; lag <= max; lag++) {
    let s = 0, a = 0, b = 0;
    for (let i = 0; i < n; i++) { s += buf[i] * buf[i + lag]; a += buf[i] ** 2; b += buf[i + lag] ** 2; }
    c[lag] = s / Math.sqrt(a * b || 1);
  }
  let peak = 0;
  for (let l = min; l <= max; l++) peak = Math.max(peak, c[l]);
  if (peak < 0.85) return 0;
  for (let l = min + 1; l < max; l++) if (c[l] > peak * 0.93 && c[l] >= c[l - 1] && c[l] >= c[l + 1]) {
    const d = c[l - 1] - 2 * c[l] + c[l + 1];
    return rate / (l + (d ? (c[l - 1] - c[l + 1]) / (2 * d) : 0));
  }
  return 0;
}

/** Pone en marcha el afinador y el metrónomo que haya dentro de «root». `notation` es una función; `onMetro` avisa de si suena. */
export function mountTools(root, notation, onMetro = () => {}) {
  const $ = s => root.querySelector(s);
  let stream, actx, raf, timer, turn = 0;

  const stopTuner = () => { turn++; cancelAnimationFrame(raf); stream?.getTracks().forEach(x => x.stop()); stream = null; $('#tn-btn').textContent = t('start'); $('#tn-note').textContent = '–'; $('#tn-msg').textContent = t('tunerHelp'); $('#tn-dial').style.setProperty('--c', 0); $('#tn-dial').classList.remove('ok'); };
  $('#tn-btn').onclick = async () => {
    if (stream) return stopTuner();
    const mine = ++turn; let mic;
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch { $('#tn-msg').textContent = t('noMic'); return; }
    if (mine !== turn) { mic.getTracks().forEach(x => x.stop()); return; }
    stream = mic;
    actx ||= new AudioContext();
    await actx.resume();
    const an = actx.createAnalyser(); an.fftSize = 4096;
    actx.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    $('#tn-btn').textContent = t('stop'); $('#tn-msg').textContent = t('listening');
    let last = 0;
    const loop = now => {
      raf = requestAnimationFrame(loop);
      if (now - last < 90) return;
      last = now;
      an.getFloatTimeDomainData(buf);
      const f = detectPitch(buf, actx.sampleRate);
      if (!f) return;
      const m = 69 + 12 * Math.log2(f / 440), n = Math.round(m), cents = Math.round((m - n) * 100);
      $('#tn-note').textContent = display(NAMES[((n % 12) + 12) % 12], notation()) + (Math.floor(n / 12) - 1);
      $('#tn-dial').style.setProperty('--c', cents);
      $('#tn-dial').classList.toggle('ok', Math.abs(cents) <= 5);
      $('#tn-msg').textContent = Math.abs(cents) <= 5 ? t('ok') : cents < 0 ? t('low') : t('high');
    };
    raf = requestAnimationFrame(loop);
  };

  let beat = 0, nextAt = 0;
  const bpm = $('#mt-bpm'), out = $('#mt-out'), dots = $('#mt-dots');
  const drawDots = () => { dots.innerHTML = '<i></i>'.repeat(+$('#mt-beats').value); beat = 0; };
  const click = (at, strong) => {
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = strong ? 1500 : 1000;
    g.gain.setValueAtTime(.4, at); g.gain.exponentialRampToValueAtTime(.001, at + .05);
    o.connect(g).connect(actx.destination); o.start(at); o.stop(at + .06);
  };
  const tick = () => {
    if (!timer) return;
    while (nextAt < actx.currentTime + .1) {
      const b = beat % dots.children.length;
      click(nextAt, b === 0);
      setTimeout(() => timer && [...dots.children].forEach((d, i) => d.classList.toggle('on', i === b)), Math.max(0, (nextAt - actx.currentTime) * 1000));
      beat++; nextAt += 60 / bpm.value;
    }
  };
  const stopMetro = () => { clearInterval(timer); timer = null; $('#mt-btn').textContent = t('start'); [...dots.children].forEach(d => d.classList.remove('on')); onMetro(false); };
  $('#mt-btn').onclick = async () => {
    if (timer) return stopMetro();
    actx ||= new AudioContext(); await actx.resume();
    beat = 0; nextAt = actx.currentTime + .05; timer = setInterval(tick, 25); $('#mt-btn').textContent = t('stop'); onMetro(true);
  };
  bpm.oninput = () => { out.textContent = bpm.value; };
  $('#mt-beats').onchange = drawDots;
  drawDots();

  return { stopTuner, stop() { stopTuner(); stopMetro(); actx?.close(); actx = null; } };
}
