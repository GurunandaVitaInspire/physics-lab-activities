// Build the numbered English recording script from the lines the app speaks.
// Writes english-voice/english-script.md (to copy into a voice generator, one block per audio file)
// and english-voice/lines.json (line number -> the app text it replaces, used to cut and map the recorded audio).
// Run: node tools/en-script.mjs
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = {}; // audio.js only needs window for speech, which is not used here
const { speakable } = await import('../src/engine/audio.js');
const { lessons } = await import('../src/data/lessons.js');
const { challenges } = await import('../src/data/challenges.js');
const fb = await import('../src/data/feedback.js');

const BLOCK_CHARS = 2500; // shortcut: one block per audio file, small enough for any voice tool; raise it if yours takes more
const norm = (t) => String(t).replace(/<\/?[a-z][^<>]*>/gi, ' ').replace(/&[a-z]+;/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rows = JSON.parse(fs.readFileSync('src/data/te-voice.json', 'utf8')); // every lab line the app speaks, in lab order

// Lines whose value changes while the lab runs, or that a voice would read badly: what to say instead (keyed by the app text)
const SAY = {
  'Candle placed at {n} cm. Now slide the screen until the flame’s image is sharp.': 'The candle is in place. Now slide the screen until the flame’s image is sharp.',
  'Candle at u = −{n} cm. Now slide the screen until the flame’s image is sharp.': 'The candle is in place. Now slide the screen until the flame’s image is sharp.',
  'Tap the protractor to mark ∠i = {angle}° from the normal at O.': 'Tap the protractor to mark the angle of incidence you chose, from the normal at O.',
  'Tap the protractor to mark ∠i = {angle}° from the normal at E.': 'Tap the protractor to mark the angle of incidence you chose, from the normal at E.',
  'Ray {n}: tap the glass slab to put it back exactly on its outline ABCD.': 'For the next ray, tap the glass slab to put it back exactly on its outline, A B C D.',
  'Ray {n}: tap the prism to put it back exactly on its outline ABC.': 'For the next ray, tap the prism to put it back exactly on its outline, A B C.',
  'Ray {n}: choose a different angle of incidence.': 'Now choose a different angle of incidence for the next ray.',
  'A ray enters a glass slab at ∠i = 40°. At what angle does it come out of the opposite parallel face?': 'A ray enters a glass slab at an angle of incidence of 40 degrees. At what angle does it come out of the opposite parallel face?',
  'A ray falls on a 60° prism at ∠i = 50° and emerges at ∠e = 47°. The angle of deviation is…': 'A ray falls on a 60 degree prism at an angle of incidence of 50 degrees, and comes out at an angle of emergence of 47 degrees. The angle of deviation is…',
  'Add cell number {n} to the holder.': 'Add one more cell to the holder.',
  'Through the glass, the lower parts of P and Q look shifted (the pins appear “broken” at the top of the slab). Move pin R{n} until it hides those images.': 'Through the glass, the lower parts of P and Q look shifted. The pins appear broken at the top of the slab. Move pin R until it hides those images.',
  'Through the glass, the lower parts of P and Q look shifted (the pins appear “broken” at the top of the slab). Move pin S{n} until it hides those images.': 'Through the glass, the lower parts of P and Q look shifted. The pins appear broken at the top of the slab. Move pin S until it hides those images.',
  'Through face AC the lower parts of P and Q appear far to one side of their heads. Move pin R{n} until it hides those images.': 'Through face A C, the lower parts of P and Q appear far to one side of their heads. Move pin R until it hides those images.',
  'Through face AC the lower parts of P and Q appear far to one side of their heads. Move pin S{n} until it hides those images.': 'Through face A C, the lower parts of P and Q appear far to one side of their heads. Move pin S until it hides those images.',
  'Choose the angle of incidence ∠i for your first ray.': 'Choose the angle of incidence for your first ray.',
  'Choose the angle of incidence ∠i on face AB.': 'Choose the angle of incidence on face A B.',
  'A negative m means a real, inverted image; |m| = 0.5 means half the size.': 'A negative m means a real, inverted image, and a magnification of 0.5 means the image is half the size.',
  'After a few days, in which tube(s) will the iron nails rust?': 'After a few days, in which tube or tubes will the iron nails rust?',
  'Aqueous comes from the Latin word for water, so (aq) shows that a substance is dissolved in water, as in HCl(aq). The other state symbols are (s) for solid, (l) for liquid and (g) for gas.': 'Aqueous comes from the Latin word for water, so the symbol a q shows that a substance is dissolved in water, as in H C L a q. The other state symbols are s for solid, l for liquid and g for gas.',
  'From R = ρl/A, resistivity is ρ = RA/l. Its unit is ohm × metre² ÷ metre, which gives ohm metre (Ω m). Ω alone is the unit of resistance, not resistivity, and Ω/m leaves out the area of cross-section.': 'From R equals rho l over A, resistivity is rho equals R A over l. Its unit is ohm times metre squared, divided by metre, which gives ohm metre. Ohm alone is the unit of resistance, not resistivity, and ohm per metre leaves out the area of cross-section.',
  'First finger – Field, seCond finger – Current, thuMb – Motion.': 'First finger for Field, second finger for Current, and thumb for Motion.',
};
const sayOf = (key) => SAY[key] ?? speakable(key);

// a te-voice row matches app text literally, or as a template ({n} = any few words)
const rowRe = rows.map(([en]) => new RegExp(`^${en.split(/\{\w+\}/).map((s) => esc(norm(s))).join('.{1,40}?')}$`, 'u'));
const rowOf = (text) => { const t = norm(text.replace(/\$\{[^}]*\}/g, '1')); return rows.findIndex((r, i) => norm(r[0]) === t || rowRe[i].test(t)); };

// { q, ..., explain } objects in a lab file: the explanation is spoken right after its question is answered
const str = `(['"\`])((?:\\\\.|(?!\\1).)*)\\1`;
const qa = (src) => [...src.matchAll(new RegExp(`\\bq:\\s*${str}[^{}]*?\\bexplain:\\s*${str}`, 'g'))].map((m) => ({ q: m[2], explain: m[4] }));

const lines = []; // { key, say, section }
const bySay = new Map();
const add = (section, key, say = sayOf(key)) => {
  const same = bySay.get(say);
  if (same) { if (!same.keys.includes(key)) same.keys.push(key); return; }
  const ln = { section, keys: [key], say }; bySay.set(say, ln); lines.push(ln);
};

const common = 'Common lines: verdicts, feedback and results';
add(common, 'Experiment complete! Review your record, then take the challenge.');
for (const t of [...fb.RIGHT, ...fb.WRONG, ...fb.TIMEOUT, ...fb.GOOD_GUESS, ...fb.BAD_GUESS]) add(common, t);
for (const t of ['Perfect! You really understood this experiment.', 'Good work! Re-read your lab record to get all three stars.', 'Keep going — try the experiment again and watch closely.']) add(common, t);

const play = new Set(Object.values(challenges).flat().map((q) => norm(q.explain)));
const used = new Set(rows.flatMap(([en], i) => (i < 4 || play.has(norm(en)) ? [i] : []))); // common lines above, Play & Learn below
for (const l of lessons) for (const e of l.experiments) {
  const src = fs.readFileSync(path.join('src/experiments', `${e.id}.js`), 'utf8');
  const code = ` ${norm(src)} `;
  const tpl = [...src.matchAll(/`([^`]*\$\{[^`]*)`/g)].filter((m) => norm(m[1].replace(/\$\{[^}]*\}/g, ' ')).length > 8).map((m) => new RegExp(`^${m[1].split(/\$\{[^}]*\}/).map((p) => esc(norm(p))).join('.{1,60}?')}$`, 'u'));
  const section = `${e.title} (${e.activity})`;
  const after = new Map(); // te row index -> explanation spoken after it
  for (const { q, explain } of qa(src)) { const i = rowOf(q); if (i < 0) throw new Error(`${e.id}: question not in te-voice.json: ${q}`); after.set(i, explain); }
  rows.forEach(([en], i) => {
    if (used.has(i)) return;
    const t = norm(en.replace(/\{\w+\}/g, '1'));
    if (!code.includes(` ${t} `) && !tpl.some((re) => re.test(t))) return;
    used.add(i); add(section, en);
    if (after.has(i)) add(section, after.get(i));
  });
}
const missed = rows.filter((r, i) => !used.has(i));
if (missed.length) throw new Error(`lab lines not placed in any experiment:\n${missed.map((r) => r[0]).join('\n')}`);

// Play & Learn: verdict (common lines) + "The answer is X." + the explanation, one clip per question
for (const l of lessons) (challenges[l.no] || []).forEach((q) => add(`Play & Learn: ${l.title}`, q.explain, `The answer is ${speakable(q.options[q.answer])}. ${sayOf(q.explain)}`));
const stale = Object.keys(SAY).filter((k) => !lines.some((ln) => ln.keys.includes(k)));
if (stale.length) throw new Error(`SAY entries that match no line (app text changed?):\n${stale.join('\n')}`);
const odd = lines.filter((ln) => /[{}ₙ₀-₉⁰-⁹∠|<>]| ,|\(s\) |  /.test(ln.say)); // left-over symbols a voice would misread
if (odd.length) throw new Error(`fix the wording of:\n${odd.map((ln) => ln.say).join('\n')}`);

// blocks: a section, split when it gets too long for one audio file
const blocks = [];
for (const [n, ln] of lines.entries()) {
  ln.n = n + 1;
  const b = blocks.at(-1), size = `${ln.n}. ${ln.say}\n`.length;
  if (!b || b.section !== ln.section || b.chars + size > BLOCK_CHARS) blocks.push({ section: ln.section, lines: [ln], chars: size });
  else { b.lines.push(ln); b.chars += size; }
}
blocks.forEach((b, i) => { b.id = String(i + 1).padStart(2, '0'); b.lines.forEach((ln) => { ln.block = b.id; }); });
const parts = blocks.reduce((m, b) => m.set(b.section, (m.get(b.section) || 0) + 1), new Map());
const seen = new Map();
const titles = blocks.map((b) => {
  const k = (seen.get(b.section) || 0) + 1; seen.set(b.section, k);
  return `${b.section}${parts.get(b.section) > 1 ? `, part ${k} of ${parts.get(b.section)}` : ''}`;
});

// the same script as plain text, for copying straight into a voice generator
const txt = ['Smart Physics Lab: English narration script', '',
  `${lines.length} lines in ${blocks.length} blocks. Make one audio file per block, named en-01.mp3, en-02.mp3 and so on.`,
  'Copy only the numbered lines under each block title, and keep the numbers in.', '',
  ...blocks.flatMap((b, i) => [`Block ${b.id}: ${titles[i]} (lines ${b.lines[0].n} to ${b.lines.at(-1).n}, save as en-${b.id}.mp3)`, '', ...b.lines.map((ln) => `${ln.n}. ${ln.say}`), '', ''])].join('\r\n');

const md = [`# Smart Physics Lab: English narration script`, '',
  `${lines.length} lines in ${blocks.length} blocks. Each block becomes one audio file.`, '',
  '**How to record**', '',
  '1. Copy one block at a time (the text inside the grey box) into your voice generator.',
  '2. Keep the numbers in. The voice reads them out, and that is how each line is found and cut into its own clip. The numbers are trimmed off the final clips.',
  `3. Save the audio as the block's file name, for example \`en-01.mp3\`. If a file keeps a default name, that is fine too: the audio is matched by what it says.`,
  '4. Put the audio files in the `english-voice` folder.', '',
  'Lines that show a changing value on screen (a distance, an angle, a cell number) are worded so they fit any value.', '',
  ...blocks.flatMap((b, i) => [`## Block ${b.id}: ${titles[i]}`, '', `Lines ${b.lines[0].n} to ${b.lines.at(-1).n}. Save as \`en-${b.id}.mp3\`.`, '', '```text', ...b.lines.map((ln) => `${ln.n}. ${ln.say}`), '```', ''])].join('\n');

fs.mkdirSync('english-voice', { recursive: true });
fs.writeFileSync('english-voice/english-script.md', md);
fs.writeFileSync('english-voice/english-script.txt', `\uFEFF${txt}`); // BOM so Notepad shows ’ and … correctly
fs.writeFileSync('english-voice/lines.json', `[\n${lines.map((ln) => JSON.stringify({ n: ln.n, block: ln.block, keys: ln.keys, say: ln.say })).join(',\n')}\n]\n`);
console.log(`${lines.length} lines, ${blocks.length} blocks -> english-voice/english-script.md`);
