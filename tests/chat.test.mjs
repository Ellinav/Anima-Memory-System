import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
function setup() {
  const events = {};
  const timers = new Set();
  const ctx = { chatId: 'new', chat: [{ is_user: false }] };
  const env = {
    context: { eventSource: { on: (name, cb) => events[name] = cb } },
    SillyTavern: { getContext: () => ctx },
    window: { TavernHelper: { getWorldbookNames: () => [] } },
    console: { log() {}, warn() {}, error() {} },
    debounceTimer: null, isGreetingSyncPending: false,
    clearRagEntry() {}, clearKnowledgeEntry() {}, initRagSettings() {}, clearLastRetrievalResult() {},
    setTimeout(fn) { timers.add(fn); return fn; }, clearTimeout: fn => timers.delete(fn),
    setInterval(fn) { timers.add(fn); return fn; }, clearInterval: fn => timers.delete(fn),
    greetings: 0, handleGreetingSwipe: () => env.greetings++,
  };
  const start = source.indexOf('let chatGeneration');
  const end = source.indexOf('// --- 用户消息上屏', start);
  assert.ok(start >= 0 && end > start);
  vm.runInNewContext(source.slice(start, end), env);
  return { ctx, timers, events, env };
}

test('only a single assistant greeting is synced after deletion', async () => {
  for (const [chat, expected] of [[[{is_user:false}],1], [[{},{}],0], [[{is_user:true}],0], [[{is_system:true}],0], [[],0]]) {
    const {ctx, events, env, timers} = setup();
    ctx.chat = chat;
    await events.chat_deleted('old');
    for (const fn of timers) fn();
    assert.equal(env.greetings, expected);
  }
});

test('a superseded initialization stops before clearing knowledge or scheduling timers', async () => {
  const {events, env, timers} = setup();
  let cleared = 0;
  env.clearKnowledgeEntry = () => cleared++;
  await Promise.all([events.chat_id_changed('a'), events.chat_id_changed(null)]);
  assert.equal(cleared, 1);
  assert.equal(timers.size, 1);
  await events.chat_id_changed(null);
  assert.equal(timers.size, 1);
});
