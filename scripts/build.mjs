// Builds dist/ : iCATALOG (files in the repo root) -> dist/icatalog, iSALES (isales/) -> dist/isales.
// Run: node scripts/build.mjs   (no dependencies)
import { cpSync, rmSync, mkdirSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const skipRoot = new Set(['isales', 'dist', 'worker', 'scripts', 'netlify', 'node_modules', 'package.json', 'package-lock.json', 'netlify.toml',
  'wrangler.jsonc', 'test-cors.js', 'README.md', 'AGENTS.md', 'ARCHITECTURE.md', 'Pages.md', 'Project.md', '.git', '.github', '.gitignore', '.nojekyll', 'scratch', '.env', '.DS_Store']);

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/icatalog', { recursive: true });
for (const f of readdirSync('.')) if (!skipRoot.has(f)) cpSync(f, join('dist/icatalog', f), { recursive: true });
cpSync('isales', 'dist/isales', { recursive: true, filter: s => !s.endsWith('README.md') });

writeFileSync('dist/index.html', `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>THE MALL</title>
<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#060c33;color:#fff;font-family:system-ui,sans-serif}a{display:block;width:240px;text-align:center;padding:16px;border:1px solid #dfa843;border-radius:12px;color:#dfa843;text-decoration:none;font-size:18px}</style></head>
<body><h1>THE MALL</h1><a href="icatalog/">iCATALOG</a><a href="isales/">iSALES</a></body></html>`);
console.log('dist ready:', existsSync('dist/icatalog/index.html'), existsSync('dist/isales/index.html'));
