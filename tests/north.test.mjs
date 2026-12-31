import test from 'node:test';
import assert from 'node:assert/strict';
import { authorize } from '../worker/index.js';

// The real north of the project may be changed by the super admin (design company) only.
const doc = n => ({ project: { plan: { northDeg: n }, photos: [] }, users: [{ id: 'a', role: 'admin', active: true }], units: {}, titles: [] });
test('project admin cannot change the north angle', async () => assert.equal(await authorize({}, { id: 'a', role: 'admin' }, doc(0), doc(42)), 'denied'));
test('super admin can change the north angle', async () => assert.equal(await authorize({}, { id: 'a', role: 'admin', superAdmin: true }, doc(0), doc(42)), null));
test('project admin can save other changes (north unchanged)', async () => assert.equal(await authorize({}, { id: 'a', role: 'admin' }, doc(0), doc(0)), null));
