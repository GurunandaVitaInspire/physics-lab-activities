// Check that every English line with a Telugu clip (src/data/te-voice.json) is still spoken by the app.
// Clips are found by their exact English wording, so rewording a line in a lab silently drops its Telugu voice.
// Run: npm run check:te   (exits 1 and lists the lines that no longer match)
import fs from 'node:fs';
import path from 'node:path';

// same as norm() in src/engine/audio.js: tags, punctuation and case ignored
const norm = (t) => String(t).replace(/<\/?[a-z][^<>]*>/gi, ' ').replace(/&[a-z]+;/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const src = walk('src').filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(f, 'utf8')).join('\n');

const code = ` ${norm(src)} `;
// text built at run time (`drop ${i + 1} of 3`): each ${…} may stand for any few words
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const templates = [...src.matchAll(/`([^`]*\$\{[^`]*)`/g)]
  .map((m) => new RegExp(`^${m[1].split(/\$\{[^}]*\}/).map((p) => esc(norm(p))).join('.{1,60}?')}$`, 'u'));
const spoken = (t) => code.includes(` ${t} `) || templates.some((re) => re.test(t));

const rows = JSON.parse(fs.readFileSync('src/data/te-voice.json', 'utf8'));
const bad = [];
for (const [en, n] of rows) {
  // {angle}, {n}: the clip is worded to fit any value, so test it with a sample value
  if (!spoken(norm(en.replace(/\{\w+\}/g, '1')))) bad.push(`clip ${n}: no longer in src/ (re-record it or restore the wording): "${en}"`);
}
bad.forEach((b) => console.log(b));
console.log(`${rows.length - bad.length} of ${rows.length} Telugu clips match the app's English text.`);
process.exit(bad.length ? 1 : 0);
