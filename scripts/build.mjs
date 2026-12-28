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

// Auto-update: one build id per deploy per app. updater.js (injected into the pages) compares it with the server (/api/version -> version.json).
{
  const upd = readFileSync('scripts/updater.js', 'utf8');
  const hashDir = (root, skip) => { const h = createHash('sha1'), walk = d => { for (const f of readdirSync(d).sort()) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (!skip.includes(f)) { h.update(p.slice(root.length)); h.update(readFileSync(p)); } } }; walk(root); return h.digest('hex').slice(0, 10); };
  const inject = (root, pages) => { for (const f of pages) { const p = join(root, f); if (!existsSync(p)) continue; let t = readFileSync(p, 'utf8'); if (!t.includes('updater.js') && t.includes('</head>')) writeFileSync(p, t.replace('</head>', '<script src="updater.js"></script>\n</head>')); } };
  const htmlOf = root => readdirSync(root).filter(f => f.endsWith('.html'));
  for (const [root, pages] of [['dist/icatalog', null], ['dist/isales', ['index.html']]]) {
    inject(root, pages || htmlOf(root));
    writeFileSync(join(root, 'updater.js'), upd);                       // placeholder id is still inside: the id is the hash of everything else
    const id = hashDir(root, ['sw.js', 'version.json', '_headers']);
    writeFileSync(join(root, 'updater.js'), upd.replace('__BUILD_ID__', id));
    writeFileSync(join(root, 'version.json'), JSON.stringify({ v: id, t: new Date().toISOString() }));
    if (root === 'dist/icatalog') { const p = join(root, 'sw.js'); writeFileSync(p, readFileSync(p, 'utf8').replace(/const CACHE_NAME\s*=\s*'[^']*';/, `const CACHE_NAME = 'thamall-${id}';`)); }
    console.log(root, 'build id', id);
  }
}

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
