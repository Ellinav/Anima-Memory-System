import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const validator = read('scripts/status_zod.js').replace(/^import .*;\r?$/gm, '').replace(/^export /gm, '');

function load() {
  const ctx = vm.createContext({
    getStatusSettings: () => ({ zod_settings: { mode: 'ui', rules: [{ path: 'hp', type: 'number', max: 100 }] } }),
    createRenderContext: data => data,
    _: {
      cloneDeep: structuredClone,
      get: (obj, key) => obj[key],
      set: (obj, key, value) => { obj[key] = value; },
      clamp: (n, min, max) => Math.max(min, Math.min(n, max)),
    },
  });
  ctx.window = ctx;
  vm.runInContext(read('lib/zod.min.js'), ctx);
  vm.runInContext(validator, ctx);
  return ctx;
}

test('the bundled browser library enforces numeric status limits without a global z alias', () => {
  const ctx = load();
  assert.equal(ctx.z, undefined);
  assert.equal(ctx.validateStatusData({ hp: 150 }, { hp: 95 }).hp, 100);
});

test('an existing host z alias still works without a Zod namespace', () => {
  const ctx = load();
  ctx.z = ctx.Zod.z;
  delete ctx.Zod;
  assert.equal(ctx.validateStatusData({ hp: 150 }, { hp: 95 }).hp, 100);
});
