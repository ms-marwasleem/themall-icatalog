// Builds dist/ : iCATALOG (files in the repo root) -> dist/icatalog, iSALES (isales/) -> dist/isales.
// Run: node scripts/build.mjs   (no dependencies)
import { cpSync, rmSync, mkdirSync, readdirSync, existsSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const skipRoot = new Set(['isales', 'dist', 'worker', 'scripts', 'netlify', 'node_modules', 'package.json', 'package-lock.json', 'netlify.toml',
  'wrangler.icatalog.jsonc', 'wrangler.isales.jsonc', 'test-cors.js', 'README.md', 'AGENTS.md', 'ARCHITECTURE.md', 'Pages.md', 'Project.md', '.git', '.github', '.gitignore', '.nojekyll', 'scratch', '.env', '.DS_Store']);

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/icatalog', { recursive: true });
for (const f of readdirSync('.')) if (!skipRoot.has(f)) cpSync(f, join('dist/icatalog', f), { recursive: true });
cpSync('isales', 'dist/isales', { recursive: true, filter: s => !s.endsWith('README.md') });

// iSALES offline: write the exact list of files into sw.js (so no file is ever forgotten or listed by mistake) and a version = hash of all contents (new deploy => devices refresh their saved copy).
{
  const root = 'dist/isales', all = [], walk = d => { for (const f of readdirSync(d).sort()) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : all.push(p.slice(root.length + 1).split('\\').join('/')); } };
  walk(root);
  const files = all.filter(f => !['sw.js', '_headers', 'README.md', '.DS_Store'].includes(f));
  const h = createHash('sha1'); for (const f of files) { h.update(f); h.update(readFileSync(join(root, f))); }
  let sw = readFileSync(join(root, 'sw.js'), 'utf8');
  sw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = 'isales-${h.digest('hex').slice(0, 10)}';`).replace(/const FILES = \[[\s\S]*?\n\];/, `const FILES = [\n "./",\n${files.map(f => ` "${f}"`).join(',\n')}\n];`);
  writeFileSync(join(root, 'sw.js'), sw);
  console.log('iSALES offline files:', files.length);
}
console.log('dist ready:', existsSync('dist/icatalog/index.html'), existsSync('dist/isales/index.html'));
