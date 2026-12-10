const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const code = fs.readFileSync(path.join(__dirname, '../scripts/status_logic.js'), 'utf8');
const macroSource = code.slice(code.indexOf('export function initStatusMacro()'), code.indexOf('function registerAnimaHidingRegex()')).replace('export ', '');
const depthModule = import('../scripts/status_render_depth.js');

for (const [name, depth, floor, markerId, visible] of [
  ['the floor before a five-floor window is skipped', 5, 4, 4, false],
  ['the first floor of a five-floor window renders', 5, 5, 5, true],
  ['older floors skip template and variable reads', 2, 7, 7, false],
  ['the lower bound is inclusive', 2, 8, 8, true],
  ['the displayed floor determines depth even if a marker was moved', 2, 7, 9, false],
  ['a missing host floor falls back to the stored marker', 2, undefined, 8, true],
  ['unlimited renders loaded history', 0, 0, 0, true],
]) {
  test(name, async () => {
    const { getStatusRenderStart } = await depthModule;
    let macro;
    const reads = [];
    const chat = Array(10).fill({});
    const sandbox = {
      console: { log() {}, error: console.error }, customMacroReplacers: [],
      SillyTavern: { getContext: () => ({ chat }) },
      getStatusRenderDepth: () => depth,
      getStatusRenderStart,
      initStatusRenderWindow() {},
      registerAnimaHidingRegex() {},
      getStatusSettings: () => {
        reads.push('settings');
        return { beautify_settings: { enabled: true, template: '<strong>{{level}}</strong>' } };
      },
      createRenderContext: data => data,
      renderAnimaTemplate: template => { reads.push('template'); return template; },
      window: {
        TavernHelper: {
          registerMacroLike: (pattern, callback) => {
            if (pattern.test('{{ANIMA_STATUS::0}}')) macro = callback;
          },
          getVariables: ({ message_id }) => {
            reads.push(message_id);
            return { anima_data: { level: 3 } };
          },
        },
      },
    };
    vm.runInNewContext(macroSource + '\ninitStatusMacro()', sandbox);
    const result = macro({ message_id: floor }, `{{ANIMA_STATUS::${markerId}}}`, String(markerId));
    assert.deepEqual(reads, visible ? ['settings', markerId, 'template'] : []);
    if (visible) assert.match(result, /<strong>3<\/strong>/);
    else assert.equal(result, '');
  });
}

for (const [name, settings, expected] of [
  ['fresh profile follows the helper default', {}, 0],
  ['uses the current helper setting', { tavern_helper: { render: { depth: 3 } } }, 3],
  ['uses the legacy helper setting when it has not migrated', { TavernHelper: { render: { render_depth: 7 } } }, 7],
  ['current unlimited wins over stale legacy and Anima values', {
    tavern_helper: { render: { depth: 0 } },
    TavernHelper: { render: { render_depth: 9 } },
    anima_memory_system: { status_render_depth: 5 },
  }, 0],
  ['an invalid input follows the helper default', { tavern_helper: { render: { depth: '' } } }, 0],
]) {
  test(name, async () => {
    const { getTavernHelperRenderDepth } = await depthModule;
    assert.equal(getTavernHelperRenderDepth(settings), expected);
  });
}
