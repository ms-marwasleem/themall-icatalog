// Design-system guard: component CSS may not hold its own sizes or colours. Everything comes from isales/css/tokens.css.
// Run: node scripts/check-tokens.mjs   (also runs inside `npm test` through tests/tokens.test.mjs)
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../isales/css/', import.meta.url);
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const listCss = (d, pre = '') => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? listCss(new URL(e.name + '/', d), pre + e.name + '/') : e.name.endsWith('.css') ? [pre + e.name] : []);
const files = listCss(dir).filter(f => !['tokens.css', 'fonts.css'].includes(f));
const defs = new Set([...strip(readFileSync(new URL('tokens.css', dir), 'utf8')).matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
const problems = [];
for (const f of files) {
  const raw = readFileSync(new URL(f, dir), 'utf8'), css = strip(raw);
  for (const m of css.matchAll(/(?:^|[;{\s])--([\w-]+)\s*:/g)) defs.add('--' + m[1]);   // tokens declared locally by a component (e.g. --tb-px)
}
for (const f of files) {
  const css = strip(readFileSync(new URL(f, dir), 'utf8'));
  const add = (what, m) => problems.push(`${f}: ${what}: ${m.trim().slice(0, 60)}`);
  if (f !== 'base.css') for (const m of css.matchAll(/font-size:\s*([^;}!]+)/g)) { const v = m[1].trim(); if (!/^(var\(|calc\(var|0$|inherit$|initial$|unset$|smaller$|larger$)/.test(v)) add('literal font-size', m[0]); }
  for (const m of css.matchAll(/(?<![\w&-])#[0-9a-fA-F]{3,8}\b(?![\w-])/g)) add('literal hex colour', m[0]);
  for (const m of css.matchAll(/rgba?\(\s*\d[^)]*\)/g)) add('literal rgb colour', m[0]);
  for (const m of css.matchAll(/(?<![\w-])white(?![\w-])\s*[;}!,)]/g)) add('colour keyword', m[0]);
  for (const m of css.matchAll(/var\((--[\w-]+)\)/g)) if (!defs.has(m[1])) add('undefined token', m[1]);
  if (f !== 'base.css') for (const m of css.matchAll(/!important/g)) add('!important', '');   // only base.css utilities ([hidden], reduced motion)
}
// JS side: no colour literals either (js/ui/palette.js reads tokens by name)
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(new URL(e.name + '/', d)) : [new URL(e.name, d)]);
for (const u of walk(new URL('../isales/js/', import.meta.url))) {
  if (!u.pathname.endsWith('.js')) continue;
  const js = readFileSync(u, 'utf8'), name = u.pathname.split('/isales/js/')[1];
  for (const m of js.matchAll(/['"`]#[0-9a-fA-F]{3,8}['"`]|rgba?\(\s*\d[^)]*\)/g)) problems.push(`js/${name}: literal colour: ${m[0]}`);
}
const bang = problems.filter(p => p.endsWith('!important: ')).length;
const real = problems.filter(p => !p.endsWith('!important: '));
if (process.argv.includes('--list')) console.log(problems.join('\n'));
console.log(`${real.length} literal/undefined token problem(s), ${bang} !important`);
const maxBang = Number(process.env.MAX_IMPORTANT ?? 0);
process.exit(real.length || bang > maxBang ? 1 : 0);
