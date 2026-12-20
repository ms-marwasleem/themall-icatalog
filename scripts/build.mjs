// Builds dist/ : iCATALOG (files in the repo root) -> dist/icatalog, iSALES (isales/) -> dist/isales.
// Run: node scripts/build.mjs   (no dependencies)
import { cpSync, rmSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const skipRoot = new Set(['isales', 'dist', 'worker', 'scripts', 'netlify', 'node_modules', 'package.json', 'package-lock.json', 'netlify.toml',
  'wrangler.icatalog.jsonc', 'wrangler.isales.jsonc', 'test-cors.js', 'README.md', 'AGENTS.md', 'ARCHITECTURE.md', 'Pages.md', 'Project.md', '.git', '.github', '.gitignore', '.nojekyll', 'scratch', '.env', '.DS_Store']);

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/icatalog', { recursive: true });
for (const f of readdirSync('.')) if (!skipRoot.has(f)) cpSync(f, join('dist/icatalog', f), { recursive: true });
cpSync('isales', 'dist/isales', { recursive: true, filter: s => !s.endsWith('README.md') });

console.log('dist ready:', existsSync('dist/icatalog/index.html'), existsSync('dist/isales/index.html'));
