// node --test tests/anima-api.test.mjs
// node tests/anima-api.test.mjs --bench [original-api.js]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inspect } from 'node:util';

const file = new URL('../scripts/api.js', import.meta.url);
const load = path => Function('window', 'document', '$', 'console', 'JSON', `'use strict';\n${readFileSync(path, 'utf8').replace(/^export /gm, '')}\nreturn { generateText, bindLogic };`);
const key = 'FAKE_SECRET_f17d', configTag = 'FAKE_CONFIG_a24b', prompt = 'FAKE_PROMPT_9dfa', reply = 'FAKE_REPLY_b099';
const markers = [key, configTag, prompt, reply];
const messages = Array.from({ length: 128 }, (_, i) => ({
    role: i % 4 === 0 ? 'system' : i % 2 === 0 ? 'assistant' : 'user', content: `${prompt}_${i} ${'合成消息 '.repeat(40)}`,
}));
const cases = [
    'openai', 'openai stream', 'openai empty', 'openai business', 'openai http', 'openai stream malformed',
    'google', 'google stream', 'google http', 'google stream malformed', 'google custom',
    'abort', 'missing key', 'rag test', 'rerank test', 'rag test http', 'llm connect http',
];

async function run(factory, name) {
    const google = name.startsWith('google');
    const stream = name.includes('stream');
    const config = { source: google ? 'google' : 'openai', url: google && !name.includes('custom') ? '' : 'https://mock.invalid',
        key: name === 'missing key' ? '' : key, model: 'synthetic-model', current_channel: configTag, stream, max_output: 512, temperature: 0.25 };
    const ctx = { extensionSettings: { anima_memory_system: { api: { llm: config } } } };
    const requests = [], notifications = [];
    const counts = { logs: 0, sensitive: 0, stringify: 0, parse: 0, bytes: 0 };
    const capture = (...args) => {
        counts.logs++;
        const text = inspect(args, { depth: null, maxArrayLength: null, maxStringLength: null });
        if (markers.some(value => text.includes(value))) counts.sensitive++;
    };
    const logger = new Proxy({}, { get: () => capture });
    const json = {
        stringify(...args) {
            const data = JSON.stringify(...args);
            counts.stringify++;
            counts.bytes += Buffer.byteLength(data);
            return data;
        },
        parse(...args) { counts.parse++; return JSON.parse(...args); },
    };
    const elements = {};
    const document = {
        getElementById(id) { return elements[id] ?? null; },
        createElement() { return { set innerHTML(value) { this.value = value; } }; },
    };
    const $ = { ajax(options) {
        requests.push([options.url, options.type, options.contentType, options.data]);
        const xhr = options.xhr?.();
        queueMicrotask(() => {
            if (name.includes('http')) {
                options.error({ status: 429, responseText: JSON.stringify({ error: { message: 'rate limited' }, detail: reply }) }, 'error');
            } else if (stream) {
                Object.assign(xhr, { readyState: 2, status: 200, responseText: '' });
                xhr.dispatchEvent(new Event('readystatechange'));
                const delta = google ? { candidates: [{ content: { parts: [{ text: reply }] } }] } : { choices: [{ delta: { content: reply } }] };
                const line = `data: ${name.includes('malformed') ? reply : JSON.stringify(delta)}\n`;
                for (const part of [line.slice(0, 10), line.slice(10)]) {
                    xhr.responseText += part;
                    xhr.dispatchEvent(new Event('progress'));
                }
                options.success();
            } else if (name === 'openai empty') options.success({ choices: [], detail: reply });
            else if (name === 'openai business') options.success({ error: { message: 'quota exceeded', detail: reply } });
            else if (name === 'rag test') options.success({ message: 'ok', detail: reply });
            else if (name === 'rerank test') options.success({ results: [{ relevance_score: 0.9 }], detail: reply });
            else if (google) options.success({ candidates: [{ content: { parts: [{ text: reply }] } }] });
            else options.success({ choices: [{ message: { content: reply } }] });
        });
        return { abort() { options.error({}, 'abort'); } };
    } };
    const window = { $, SillyTavern: { getContext: () => ctx }, XMLHttpRequest: EventTarget,
        toastr: { success: text => notifications.push(['success', text]), error: text => notifications.push(['error', text]) } };
    const api = factory(window, document, $, logger, json);
    let result;
    if (name.includes('test') || name.includes('connect')) {
        const [type, action] = name.split(' ');
        for (const field of ['source', 'model', 'url', 'key']) elements[`anima-${type}-${field}`] = { value: config[field], addEventListener() {} };
        const button = elements[`btn-${action}-${type}`] = { addEventListener(event, callback) { this[event] = callback; }, innerHTML: 'ready' };
        api.bindLogic(type);
        await button.click();
        assert.equal(button.disabled, false);
        assert.equal(button.innerHTML, 'ready');
        assert.equal(notifications.length, 1);
        assert.equal(notifications[0][0], name.includes('http') ? 'error' : 'success');
        if (name.includes('http')) assert.match(notifications[0][1], /rate limited/);
    } else {
        const controller = new AbortController();
        const pending = api.generateText(messages, 'llm', null, { signal: controller.signal });
        if (name === 'abort') controller.abort();
        try { result = await pending; } catch (error) { result = [error.name, error.message]; }
        if (name === 'abort') assert.deepEqual(result, ['AbortError', '请求已取消']);
        else if (name === 'missing key') assert.deepEqual(result, ['Error', '未配置 LLM 的 API Key 或 URL (请检查设置面板)']);
        else if (name.includes('http')) assert.deepEqual(result, ['Error', '错误码 429: rate limited']);
        else if (name.includes('malformed')) assert.deepEqual(result, ['Error', '内容不完整或解析错误']);
        else if (name.includes('empty')) assert.deepEqual(result, ['Error', '回复内容为空']);
        else if (name.includes('business')) assert.deepEqual(result, ['Error', 'API 业务错误: quota exceeded']);
        else assert.equal(result, reply);
    }
    assert.equal(requests.length, name === 'missing key' ? 0 : 1);
    if (requests.length) {
        const request = JSON.parse(requests[0][3]);
        if (name.startsWith('rag')) assert.equal(request.apiConfig.key, key);
        else if (google && !config.url) assert.ok(request.targetUrl.endsWith(`?key=${key}`));
        else assert.equal(request.headers.Authorization, `Bearer ${key}`);
        if (!notifications.length) {
            assert.equal(request.isStream, stream);
            if (google) assert.equal(request.body.contents[0].parts[0].text, messages[0].content + '\n\n' + messages[1].content);
            else assert.deepEqual(request.body.messages, messages.map((m, i) => i && m.role === 'system' ? { ...m, role: 'user' } : m));
        }
    }
    return { counts, behavior: { requests, notifications, result } };
}

const current = load(file);
if (process.argv[2] === '--bench') {
    const factory = process.argv[3] ? load(process.argv[3]) : current;
    const digest = createHash('sha256');
    const total = { logs: 0, sensitive: 0, stringify: 0, parse: 0, bytes: 0 };
    for (const name of cases) {
        const { counts, behavior } = await run(factory, name);
        for (let i = 1; i < 5; i++) assert.deepEqual(await run(factory, name), { counts, behavior });
        for (const k of Object.keys(total)) total[k] += counts[k];
        digest.update(JSON.stringify(behavior));
        console.log(name, counts);
    }
    console.log('per round', total, digest.digest('hex'));
} else {
    for (const name of cases) test(`Anima API ${name} keeps payloads out of the console and encodes only the wire request`, async () => {
        const { counts, behavior } = await run(current, name);
        assert.equal(counts.logs, 0);
        assert.equal(counts.stringify, behavior.requests.length);
        assert.equal(counts.bytes, behavior.requests.reduce((n, r) => n + Buffer.byteLength(r[3]), 0));
    });
}
