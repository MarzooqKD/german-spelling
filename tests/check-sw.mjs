// Checks that sw.js precaches every file the app serves (run: node tests/check-sw.mjs).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const listed = new Set([...sw.matchAll(/^\s+'([^']+)',$/gm)].map((m) => m[1]));

const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
const needed = [
  'index.html', 'manifest.json',
  ...['css', 'js', 'data', 'fonts', 'icons'].flatMap(walk).filter((f) => !/\.(md|DS_Store)$/.test(f)),
];

const missing = needed.filter((f) => !listed.has(f));
const extra = [...listed].filter((f) => f !== './' && !fs.existsSync(path.join(root, f)));
if (missing.length || extra.length) {
  if (missing.length) console.log('not precached:', missing.join(', '));
  if (extra.length) console.log('listed but missing on disk:', extra.join(', '));
  process.exit(1);
}
console.log(`sw.js precaches all ${needed.length} files`);
