// Synthesised sound effects (no audio files), ambient lab hum, and voice narration.
let ctx = null;
const state = { sound: load('ssl.sound', true), voice: load('ssl.voice', true) };
function load(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } }
function save(k, v) { try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* storage unavailable */ } }

function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
function noiseBuffer(c, sec = 1) {
  const b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b;
}
function env(g, c, a = 0.005, peak = 0.3, d = 0.2, t0 = c.currentTime) {
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
}
function tone(freq, { type = 'sine', dur = 0.15, vol = 0.15, at = 0, slide } = {}) {
  const c = ac(); if (!c) return; const t0 = c.currentTime + at;
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  env(g, c, 0.005, vol, dur, t0); o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise({ dur = 0.3, vol = 0.1, freq = 1200, q = 0.8, type = 'bandpass', at = 0 } = {}) {
  const c = ac(); if (!c) return; const t0 = c.currentTime + at;
  const s = c.createBufferSource(); s.buffer = noiseBuffer(c, dur + 0.1);
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); env(g, c, 0.01, vol, dur, t0); s.connect(f).connect(g).connect(c.destination); s.start(t0); s.stop(t0 + dur + 0.1);
}

const sounds = {
  click: () => tone(880, { type: 'triangle', dur: 0.06, vol: 0.08 }),
  drop: () => { tone(420, { type: 'sine', dur: 0.08, vol: 0.12 }); tone(1600, { type: 'sine', dur: 0.12, vol: 0.05, at: 0.02 }); },
  glass: () => { tone(2400, { dur: 0.4, vol: 0.05 }); tone(3600, { dur: 0.3, vol: 0.03, at: 0.01 }); },
  pour: () => noise({ dur: 1.6, vol: 0.06, freq: 900, q: 0.6 }),
  fizz: () => { for (let i = 0; i < 10; i++) noise({ dur: 0.08, vol: 0.03, freq: 3000 + Math.random() * 3000, q: 4, at: i * 0.09 }); },
  pop: () => { noise({ dur: 0.12, vol: 0.35, freq: 600, q: 0.7, type: 'lowpass' }); tone(180, { dur: 0.15, vol: 0.25, slide: 60 }); },
  strike: () => { noise({ dur: 0.25, vol: 0.12, freq: 2500, q: 0.5 }); noise({ dur: 0.6, vol: 0.05, freq: 500, q: 0.5, at: 0.15 }); },
  whoosh: () => noise({ dur: 0.7, vol: 0.12, freq: 400, q: 0.4 }),
  hiss: () => noise({ dur: 1.2, vol: 0.05, freq: 5000, q: 0.5 }),
  switch: () => { tone(200, { type: 'square', dur: 0.03, vol: 0.06 }); noise({ dur: 0.04, vol: 0.1, freq: 3000 }); },
  success: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.25, vol: 0.09, at: i * 0.09 })); },
  step: () => { tone(660, { type: 'sine', dur: 0.12, vol: 0.07 }); tone(990, { type: 'sine', dur: 0.18, vol: 0.06, at: 0.08 }); },
  wrong: () => { tone(220, { type: 'sawtooth', dur: 0.18, vol: 0.05 }); tone(180, { type: 'sawtooth', dur: 0.2, vol: 0.05, at: 0.12 }); },
  tick: () => tone(1500, { type: 'square', dur: 0.015, vol: 0.03 }),
  hum: () => tone(100, { type: 'sine', dur: 0.8, vol: 0.05 }),
};

export function sfx(name) { if (!state.sound) return; try { sounds[name]?.(); } catch { /* ignore */ } }
export function setSound(v) { state.sound = v; save('ssl.sound', v); if (!v) stopSpeech(); }
export function soundOn() { return state.sound; }
export function setVoice(v) { state.voice = v; save('ssl.voice', v); if (!v) stopSpeech(); }
export function voiceOn() { return state.voice; }
export function unlockAudio() { ac(); }

let voice = null;
function pickVoice() {
  if (voice || !('speechSynthesis' in window)) return voice;
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => /en-IN/i.test(v.lang)) || vs.find((v) => /en-GB/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
  return voice;
}
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { voice = null; pickVoice(); };

const SUB = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
/**
 * Turn science text into something a speech engine reads the way a teacher would:
 * CuSO₄·5H₂O → "C U S O 4, 5 H 2 O", 2H₂ + O₂ → 2H₂O → "2 H 2 plus O 2 gives 2 H 2 O", R ∝ l → "R is proportional to l".
 */
export function speakable(html) {
  let t = String(html).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, ' and ');
  t = t.replace(/(\d)\s?–\s?(\d)/g, '$1 to $2').replace(/\b([A-Z])–([A-Z])\b/g, '$1 $2') // 2–3 drops, V–I graph
    .replace(/(^|\s)[–—−-](?=[A-Z(])/g, '$1') // the –OH group
    .replace(/\bp\.d\.(s?)/g, 'potential difference$1').replace(/(\d)½/g, '$1 and a half ').replace(/\bR([spt])\b/g, 'R $1').replace(/VIBGYOR/g, 'Vibgyor');
  t = t.replace(/[₀-₉]/g, (c) => SUB[c])
    .replace(/([²³]?)([⁺⁻])/g, (m, n, s) => ` ${n === '²' ? 'two ' : n === '³' ? 'three ' : ''}${s === '⁺' ? 'plus' : 'minus'}`) // Pb²⁺ → "Pb two plus"
    .replace(/²/g, ' squared ').replace(/³/g, ' cubed ').replace(/÷/g, ' divided by ');
  // chemical formulas: two or more element symbols, or a symbol with a count (H2O, NaHCO3, KMnO4, NO2)
  // chemical formulas, with an optional coefficient: 2HCl, 5H2O, NaHCO3, KMnO4, NO2 (not ordinary words)
  t = t.replace(/(^|[^A-Za-z0-9])(\d*)((?:[A-Z][a-z]?\d*)+)(?![A-Za-z0-9])/g, (m, pre, coef, body) => {
    const parts = body.match(/[A-Z][a-z]?\d*/g);
    if (parts.length < 2 && !/\d/.test(body)) return m;
    const said = body.match(/[A-Z][a-z]?|\d+/g).map((p) => (/\d/.test(p) ? p : p.toUpperCase().split('').join(' '))).join(' ');
    return `${pre}${coef ? coef + ' ' : ''}${said}`;
  });
  t = t.replace(/\)(\d+)/g, ') whole $1') // Ca(OH)₂ → "C A (O H) whole 2"
    .replace(/(?<![A-Za-z])(Zn|Fe|Cu|Pb|Ca|Na|Mg|Ag|Hg|Cl)(?![a-z])/g, (m) => ` ${m.toUpperCase().split('').join(' ')} `) // lone symbols: Zn, Cu²⁺
    .replace(/([A-Z\d)])\s?\((aq|s|g|l)\)/g, (m, c, st) => `${c} ${{ aq: 'aqueous', s: 'solid', g: 'gas', l: 'liquid' }[st]}`) // Zn(s), not tube(s)
    .replace(/(\d) D\b/g, '$1 dioptre').replace(/Ω(?=\s+resistors?\b)/g, ' ohm');
  return t
    .replace(/·/g, ', ').replace(/½/g, ' half ').replace(/→/g, ' gives ').replace(/⇌/g, ' gives ').replace(/∝/g, ' is proportional to ')
    .replace(/Ω\s?m\b/g, ' ohm metre').replace(/(^|[^\d.])1\s?Ω/g, '$1 1 ohm').replace(/Ω/g, ' ohms').replace(/ρ/g, ' rho ').replace(/°C/g, ' degrees Celsius').replace(/°/g, ' degrees')
    .replace(/\s[−-]\s/g, ' minus ').replace(/\s\+\s/g, ' plus ').replace(/\s=\s/g, ' equals ').replace(/\s×\s/g, ' times ')
    .replace(/(\w)\s?\/\s?(\w)/g, '$1 over $2').replace(/~/g, 'about ').replace(/≈/g, ' approximately ').replace(/≠/g, ' is not equal to ').replace(/[≥]/g, ' at least ').replace(/[≤]/g, ' at most ').replace(/[—–]/g, ', ')
    .replace(/∠/g, ' angle ').replace(/⁄/g, ' over ').replace(/</g, ' is less than ').replace(/>/g, ' is greater than ').replace(/λ/g, ' lambda ').replace(/[|↑↓]/g, '')
    .replace(/−/g, ' minus ').replace(/=/g, ' equals ')
    .replace(/\s+/g, ' ').replace(/ ([.,;:!?)])/g, '$1').replace(/\( /g, '(').replace(/,(\s*,)+/g, ',').trim();
}

/**
 * Read text aloud with the device's built-in voice (works offline, nothing to download).
 * Returns false when speech is unavailable or muted. onEnd also fires when speech is cancelled.
 */
export function speak(text, { onStart, onEnd, force = false, parts, optional = false } = {}) {
  if ((!force && (!state.voice || !state.sound)) || !text) return false;
  const list = parts || [text];
  // recorded clips when every part of the line has one: the chosen language (Telugu, Hindi), else English; anything else uses the device's voice
  const own = lang !== 'en' && voices[lang] && list.map((p) => clipOf(lang, p));
  if (optional && own && !own.every(Boolean)) return false; // extra feedback with no clip in the chosen language yet: stay quiet, don't switch language
  const en = list.map((p) => clipOf('en', p));
  stopSpeech();
  if (own && own.every(Boolean)) { playClips(own.map((n) => clipUrl(lang, n)), list, onStart, onEnd); return true; }
  if (en.every(Boolean)) { playClips(en.map((n) => clipUrl('en', n)), list, onStart, onEnd); return true; }
  return sayEnglish(text, onStart, onEnd);
}

/** One of several ways to say the same thing, never the same one twice in a row. Only lines recorded in the current language. */
const lastPick = new Map();
export function vary(lines) {
  const said = voices[lang] ? lines.filter((t) => clipOf(lang, t)) : lines;
  const pool = said.length ? said : lines.slice(0, 1);
  const fresh = pool.length > 1 ? pool.filter((t) => t !== lastPick.get(lines)) : pool;
  const t = fresh[Math.floor(Math.random() * fresh.length)];
  lastPick.set(lines, t);
  return t;
}
function sayEnglish(text, onStart, onEnd) {
  if (!('speechSynthesis' in window)) { onEnd?.(); return false; }
  try {
    const u = new SpeechSynthesisUtterance(speakable(text));
    const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-IN';
    u.rate = 0.95; u.pitch = 1.02; u.volume = 0.95;
    if (onStart) u.onstart = onStart;
    if (onEnd) { u.onend = onEnd; u.onerror = onEnd; }
    speechSynthesis.speak(u);
    return true;
  } catch { return false; }
}
export function stopSpeech() {
  if (clip) { clip.pause(); clip = null; const f = clipEnd; clipEnd = null; f?.(); }
  try { speechSynthesis.cancel(); } catch { /* ignore */ }
}

/* ---- Recorded narration: clips in /<language>/NNN.mp3, looked up by the English line they replace ---- */
const RECORDED = { // bump a cache name when its clips are re-recorded; old copies are then dropped (sw.js keeps any ssl-<language>-*)
  en: { rows: () => import('../data/en-voice.json'), cache: 'ssl-en-v1', label: 'EN' },
  te: { rows: () => import('../data/te-voice.json'), cache: 'ssl-te-v1', label: 'తె' },
  hi: { rows: () => import('../data/hi-voice.json'), cache: 'ssl-hi-v1', label: 'हि' },
};
let lang = (() => { try { const l = localStorage.getItem('ssl.lang'); return l in RECORDED ? l : 'en'; } catch { return 'en'; } })();
const voices = {}; // language -> { map, patterns }, once its clip list has loaded
let clip = null, clipEnd = null;
const norm = (t) => String(t) // keep in step with tools/check-te.mjs
  .replace(/<\/?[a-z][^<>]*>/gi, ' ').replace(/&[a-z]+;/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const clipUrl = (l, n) => `/${l}/${String(n).padStart(3, '0')}.mp3`;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clipOf = (l, p) => { const v = voices[l]; if (!v) return undefined; const t = norm(p); return v.map.get(t) ?? v.patterns.find(([re]) => re.test(t))?.[1]; };

function playClips(urls, texts, onStart, onEnd) {
  const parts = urls.map((u) => new Audio(u)); // every part starts loading now: no pause mid-line while the next one downloads
  let i = 0; clipEnd = onEnd;
  const next = () => {
    if (i === parts.length) { clip = null; clipEnd = null; onEnd?.(); return; }
    const a = parts[i++]; clip = a;
    const go = () => { if (clip === a) next(); }; // ignore clips already stopped or replaced
    a.onended = go;
    // clip not downloaded and no internet: say the rest of the line with the device's voice rather than nothing
    a.onerror = () => { if (clip !== a) return; clip = null; clipEnd = null; sayEnglish(texts.slice(i - 1).join(' '), null, onEnd); };
    if (a.error) { a.onerror(); return; } // failed while loading ahead, before it had a handler
    a.play().catch((e) => { if (e.name === 'NotAllowedError') go(); }); // load failures arrive as onerror
  };
  next(); onStart?.();
}

async function loadVoice(l) {
  const rows = (await RECORDED[l].rows()).default;
  // "Ray {n}: …", "∠i = {angle}°": these clips are worded to fit any value, so {…} matches whatever is said there
  voices[l] = {
    map: new Map(rows.map(([en, n]) => [norm(en), n])),
    patterns: rows.filter(([en]) => /\{\w+\}/.test(en)).map(([en, n]) => [new RegExp(`^${en.split(/\{\w+\}/).map((s) => esc(norm(s))).join('.{1,40}?')}$`, 'u'), n]),
  };
  // keep the chosen language's clips for offline use, one at a time in the background (not on "save data" or 2G)
  const conn = navigator.connection;
  if (!('caches' in window) || (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')))) return;
  // wait until the page and its 3D assets have loaded, so clip downloads don't slow the first screen
  if (document.readyState !== 'complete') await new Promise((r) => addEventListener('load', r, { once: true }));
  await new Promise((r) => setTimeout(r, 4000));
  const { cache } = RECORDED[l], prefix = cache.replace(/v\d+$/, '');
  for (const k of await caches.keys()) if (k.startsWith(prefix) && k !== cache) await caches.delete(k); // old recordings
  const c = await caches.open(cache);
  for (const n of new Set(rows.map((r) => r[1]))) {
    if (lang !== l) return;
    const u = clipUrl(l, n);
    try { if (!(await c.match(u))) await c.add(u); } catch { return; /* offline: try again next visit */ }
  }
}
export function language() { return lang; }
/** Short label for the language button: EN, తె, हि. */
export function languageLabel() { return RECORDED[lang]?.label || 'EN'; }
/** The language button steps through English, Telugu and Hindi. */
export function nextLanguage() { const ls = Object.keys(RECORDED); setLanguage(ls[(ls.indexOf(lang) + 1) % ls.length]); }
export function setLanguage(l) {
  lang = l; try { localStorage.setItem('ssl.lang', l); } catch { /* storage unavailable */ }
  stopSpeech();
  loadVoice(l).catch(() => {});
}
loadVoice('en').catch(() => {}); // English clips also stand in for any line Telugu or Hindi has no clip for
if (lang !== 'en') loadVoice(lang).catch(() => {});
