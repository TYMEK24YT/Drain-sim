// Quick check without a browser: every module bundles, translations are sound, places have what the menu needs.   npm run check
import fs from 'fs';
import { build } from 'esbuild';
import { texts } from './texts.mjs';
let bad = 0;
const fail = t => {
  console.log('✗ ' + t);
  bad++;
};
const r = await build({ entryPoints: ['js/main.js'], bundle: true, write: false, format: 'iife', logLevel: 'silent' }).catch(e => {
  fail(e.message);
  return null;
});
if (r) for (const w of r.warnings) fail(`${w.location?.file}:${w.location?.line} ${w.text}`);
const keys = texts(),
  holes = s => (s.match(/\{\w+\}/g) || []).sort().join();
for (const f of fs.readdirSync('locales')) {
  if (!/^[a-z].*\.json$/.test(f)) continue;
  const d = JSON.parse(fs.readFileSync('locales/' + f, 'utf8'));
  for (const k in d) if (d[k] && holes(k) !== holes(d[k])) fail(`${f}: {placeholders} differ in "${k}"`);
  if (f === 'pl.json') for (const k of keys) if (!d[k]) fail(`pl.json: missing "${k}"`);
}
const src = fs
    .readdirSync('js')
    .filter(f => /\.js$/.test(f))
    .map(f => fs.readFileSync('js/' + f, 'utf8'))
    .join('\n'),
  ids = [...src.matchAll(/\bid: '([a-z]+)',\s*name: '/g)].map(m => m[1]);
if (new Set(ids).size !== ids.length) fail('two places have the same id');
for (const id of ids) if (!fs.existsSync(`assets/levels/${id}.jpg`)) fail(`no picture assets/levels/${id}.jpg`);
if (ids.length < 18) fail('expected at least 18 places, found ' + ids.length);
for (const f of ['index.html', 'style.css'])
  if (/https?:\/\/(?!www\.w3\.org)/.test(fs.readFileSync(f, 'utf8'))) fail(f + ' loads something from the internet');
console.log(
  bad
    ? `${bad} problem(s)`
    : `✓ ${ids.length} places, ${keys.size} texts, ${fs.readdirSync('locales').filter(f => /^[a-z]/.test(f)).length + 1} languages`
);
process.exitCode = bad ? 1 : 0;
