// Packs the whole game into one file that works offline after a double click:   npm run build
import { build } from 'esbuild';
import fs from 'fs';
const b64 = (f, t) => `data:${t};base64,` + fs.readFileSync(f).toString('base64');
const pictures = {
  name: 'pictures',
  setup: b =>
    b.onLoad({ filter: /thumbs\.js$/ }, a => ({
      contents: fs.readFileSync(a.path, 'utf8').replace(/"\.\/(assets\/[\w/-]+\.jpg)"/g, (_, f) => JSON.stringify(b64(f, 'image/jpeg'))),
      loader: 'js',
    })),
};
const js = (
  await build({ entryPoints: ['js/main.js'], bundle: true, minify: true, write: false, format: 'iife', legalComments: 'none', plugins: [pictures] })
).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const css = fs.readFileSync('style.css', 'utf8').replace(/url\((node_modules\/[^)]+\.woff2)\)/g, (_, f) => `url(${b64(f, 'font/woff2')})`);
const licences = ['three.js, MIT, (c) 2010-2024 three.js authors', 'Figtree font, SIL Open Font License 1.1, (c) 2022 The Figtree Project Authors'];
const html = fs
  .readFileSync('index.html', 'utf8')
  .replace(/<script type="importmap">.*?<\/script>\n/s, '')
  .replace(
    '<link rel="stylesheet" href="style.css">',
    () => `<!-- Drain Sim, MIT licence. Contains: ${licences.join('; ')} -->\n<style>\n${css}</style>`
  )
  .replace('<script type="module" src="js/main.js"></script>', () => `<script>${js}</script>`);
fs.writeFileSync('DrainSim.html', html);
console.log((html.length / 1e6).toFixed(2) + ' MB');
