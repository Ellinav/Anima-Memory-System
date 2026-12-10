const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const ui = read('scripts/status.js');
const settingsMarkup = ui.match(/const beautifyHtml = (`[\s\S]*?`);/)[1];
const start = ui.indexOf('function initBeautifyModule()');
const end = ui.indexOf('\n}', start) + 2;
const settingsBindings = ui.slice(start, end);
const template = JSON.parse(fs.readFileSync(process.env.ANIMA_BEAUTIFY_TEMPLATE, 'utf8').replace(/^\uFEFF/, '')).template;
const jquery = fs.readFileSync(path.join(process.env.SILLYTAVERN_ROOT, 'public/lib/jquery-3.5.1.min.js'), 'utf8');
const base = 'http://anima.test';

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.ANIMA_CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (url.pathname === '/') return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><style>body{background:#18191d;color:#eee;font:15px system-ui}#anima-overlay{position:relative;inset:auto;width:auto;height:auto;margin:0}.mes{padding:6px}</style><div id="anima-overlay"><div id="settings"></div></div><div id="chat"></div>',
      });
      const file = path.join(root, url.pathname);
      return route.fulfill({ path: file, contentType: file.endsWith('.js') ? 'text/javascript' : 'text/css' });
    });
    async function boot() {
      await page.goto(base);
      await page.addScriptTag({ content: jquery });
      await page.evaluate(async ({ settingsMarkup, settingsBindings, template }) => {
        const marker = /\{\{ANIMA_STATUS::(\d+)\}\}/g;
        const makeChat = length => Array.from({ length }, (_, i) => ({
          mes: `正文 ${i}${i % 2 ? `\n\n{{ANIMA_STATUS::${i}}}` : ''}`,
          variables: { anima_data: { 人物: { 状态: `快照 ${i}` } } },
        }));
        const chatEl = document.getElementById('chat');
        const reads = [];
        const refreshed = [];
        const fields = { anima_beautify_template: { enabled: true, template } };
        const extensionSettings = JSON.parse(localStorage.getItem('settings') ||
          '{"tavern_helper":{"render":{"depth":5}},"anima_memory_system":{"status_render_depth":2}}');
        const handlers = new Map();
        const eventSource = {
          on: (event, fn) => handlers.set(event, [...(handlers.get(event) || []), fn]),
          emit: async (event, ...args) => {
            for (const fn of handlers.get(event) || []) await fn(...args);
          },
        };
        const ctx = {
          chat: makeChat(60), chatId: 'chat-a', characterId: 0,
          characters: [{ name: '一刀', data: { extensions: fields } }],
          name1: '玩家', name2: '一刀',
          extensionSettings, eventSource, eventTypes: { SETTINGS_UPDATED: 'settings_updated' },
          saveSettingsDebounced: () => localStorage.setItem('settings', JSON.stringify(extensionSettings)),
          writeExtensionField: async (_, key, value) => { fields[key] = value; },
          updateMessageBlock: (id, message) => {
            chatEl.querySelector(`[mesid="${id}"] .mes_text`).textContent = message.mes;
          },
        };
        let expand;
        window.SillyTavern = { getContext: () => ctx };
        window.TavernHelper = {
          registerMacroLike: (pattern, callback) => {
            if (pattern.source === marker.source) expand = callback;
          },
          getVariables: ({ message_id }) => { reads.push(message_id); return ctx.chat[message_id].variables; },
          refreshOneMessage: async id => {
            refreshed.push(id);
            ctx.updateMessageBlock(id, ctx.chat[id]);
            await eventSource.emit('character_message_rendered', id);
          },
        };
        eventSource.on('character_message_rendered', id => {
          draw(chatEl.querySelector(`[mesid="${id}"] .mes_text`), ctx.chat[id], id);
        });
        const logic = await import('/scripts/status_logic.js');
        const currentSettings = logic.getStatusSettings();
        new Function('currentSettings', 'escapeHtml', 'refreshStatusBeautification', `
          document.getElementById('settings').innerHTML = ${settingsMarkup};
          ${settingsBindings}
          initBeautifyModule();
        `)(currentSettings, text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;'), logic.refreshStatusBeautification);
        logic.initStatusMacro();
        function draw(el, message, id) {
          el.innerHTML = message.mes.replace(marker, (match, captured) => expand({ message_id: id }, match, captured));
        }
        function row(id) {
          const el = document.createElement('div');
          el.className = 'mes';
          el.setAttribute('mesid', id);
          el.innerHTML = '<div class="mes_text"></div>';
          draw(el.firstChild, ctx.chat[id], id);
          return el;
        }
        for (let id = 48; id < ctx.chat.length; id++) chatEl.append(row(id));
        window.fixture = {
          changeHelperDepth: async depth => {
            extensionSettings.tavern_helper = { render: { depth } };
            ctx.saveSettingsDebounced();
            await eventSource.emit('settings_updated');
          },
          snapshot: () => ({
            reads: [...reads], refreshed: [...refreshed], count: chatEl.children.length,
            panels: Array.from(chatEl.querySelectorAll('[data-anima-status-panel]'), el => Number(el.closest('.mes').getAttribute('mesid'))),
          }),
          reset: () => { reads.length = 0; refreshed.length = 0; },
          showOlder: () => chatEl.prepend(...Array.from({ length: 48 }, (_, id) => row(id))),
          append: () => {
            ctx.chat.push({ mes: '新用户楼层' });
            chatEl.append(row(ctx.chat.length - 1));
          },
          pop: () => { ctx.chat.pop(); chatEl.lastElementChild.remove(); },
          switchChat: () => {
            ctx.chatId = 'chat-b';
            ctx.chat = makeChat(4);
            chatEl.replaceChildren(...ctx.chat.map((_, id) => row(id)));
          },
          data: id => ctx.chat[id],
        };
      }, { settingsMarkup, settingsBindings, template });
    }
    const snapshot = () => page.evaluate(() => fixture.snapshot());
    const reset = () => page.evaluate(() => fixture.reset());
    const changeDepth = depth => page.evaluate(value => fixture.changeHelperDepth(value), depth);
    await boot();
    assert.deepEqual(await snapshot(), { reads: [55, 57, 59], refreshed: [], count: 12, panels: [55, 57, 59] });
    assert.equal(await page.locator('[data-anima-status-panel] details.anm').count(), 6);
    const originalFloor = await page.evaluate(() => fixture.data(55));
    await reset();
    await page.evaluate(() => fixture.showOlder());
    assert.deepEqual(await snapshot(), { reads: [], refreshed: [], count: 60, panels: [55, 57, 59] });
    await page.evaluate(() => fixture.append());
    assert.deepEqual(await snapshot(), { reads: [], refreshed: [], count: 61, panels: [57, 59] });
    assert.equal((await page.locator('.mes[mesid="55"] .mes_text').textContent()).trim(), '正文 55');
    await page.evaluate(() => fixture.pop());
    assert.deepEqual(await snapshot(), { reads: [55], refreshed: [55], count: 60, panels: [55, 57, 59] });
    await reset();
    await changeDepth(9);
    assert.deepEqual(await snapshot(), { reads: [51, 53], refreshed: [51, 53], count: 60, panels: [51, 53, 55, 57, 59] });
    await reset();
    await changeDepth(2);
    assert.deepEqual(await snapshot(), { reads: [], refreshed: [], count: 60, panels: [59] });
    assert.deepEqual(await page.evaluate(() => fixture.data(55)), originalFloor);
    await boot();
    assert.equal(await page.locator('#beautify-render-depth').count(), 0);
    assert.deepEqual(await snapshot(), { reads: [59], refreshed: [], count: 12, panels: [59] });
    await reset();
    await changeDepth(0);
    assert.deepEqual(await snapshot(), { reads: [49, 51, 53, 55, 57], refreshed: [49, 51, 53, 55, 57], count: 12, panels: [49, 51, 53, 55, 57, 59] });
    await changeDepth(2);
    await reset();
    await page.evaluate(() => fixture.switchChat());
    assert.deepEqual(await snapshot(), { reads: [3], refreshed: [], count: 4, panels: [3] });
    const beautySwitch = page.locator('label.anima-switch:has(#toggle_beautify_enabled)');
    await beautySwitch.click();
    assert.equal((await snapshot()).panels.length, 0);
    await beautySwitch.click();
    assert.deepEqual((await snapshot()).panels, [3]);
    const bounds = await page.getByText('状态栏渲染深度', { exact: true }).boundingBox();
    assert(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 390);
    if (process.env.ANIMA_UI_OUTPUT) await page.screenshot({ path: process.env.ANIMA_UI_OUTPUT });
    assert.deepEqual(errors, []);
    console.log('390px Chromium: full template, 60 floors, append/evict, delete/restore, helper setting changes and reload, unlimited, switch chat and beauty toggle passed.');
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
