import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
test('design-system guard: no literal sizes/colours in component CSS', () => {
  const r = spawnSync(process.execPath, ['scripts/check-tokens.mjs', '--list'], { encoding: 'utf8', env: { ...process.env, MAX_IMPORTANT: '0' } });
  assert.equal(r.status, 0, r.stdout);
});
