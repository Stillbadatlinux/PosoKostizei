import { test } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { open, windows } from '../pipeline/db.mjs'; import { store } from '../pipeline/kimdis-import.mjs'; import { row } from '../pipeline/diavgeia-import.mjs'; import { index, find, query } from '../pipeline/search.mjs';
import { makeClaude, OverBudget, Unusable } from '../pipeline/claude.mjs'; import { run } from '../pipeline/auto.mjs'; import { own, handler } from '../pipeline/serve.mjs'; import * as T from '../site/tasks.js'; import { build } from '../pipeline/build.mjs';

/** Speaks the Messages API's streaming format; `replies` are taken in order. */
async function mock(replies) {
  const seen = [], server = http.createServer((req, res) => { let s = ''; req.on('data', d => (s += d)); req.on('end', () => {
    const body = JSON.parse(s); seen.push(body); const r = replies.shift(), msg = { id: 'm', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 0 } };
    res.writeHead(200, { 'content-type': 'text/event-stream' }); const send = x => res.write(`event: ${x.type}\ndata: ${JSON.stringify(x)}\n\n`); send({ type: 'message_start', message: msg });
    (r.content || [{ type: 'text', text: JSON.stringify(r.json) }]).forEach((b, i) => { send({ type: 'content_block_start', index: i, content_block: b.type === 'text' ? { type: 'text', text: '' } : b }); if (b.type === 'text') send({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: b.text } }); send({ type: 'content_block_stop', index: i }); });
    send({ type: 'message_delta', delta: { stop_reason: r.stop || 'end_turn', stop_sequence: null }, usage: { input_tokens: 1000, output_tokens: 1000, server_tool_use: { web_search_requests: r.searches || 0, web_fetch_requests: 0 } } }); send({ type: 'message_stop' }); res.end(); }); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  return { seen, client: new Anthropic({ apiKey: 'test', baseURL: `http://127.0.0.1:${server.address().port}`, maxRetries: 0 }), close: () => { server.closeAllConnections(); server.close(); } };
}
const k = (id, desc, qty, cost, extra = {}) => ({ referenceNumber: id, contractSignedDate: '2026-05-04', organization: { value: 'ΔΗΜΟΣ ΔΟΚΙΜΗΣ' }, contractType: { value: 'Προμήθειες' }, totalCostWithoutVAT: cost, auctionRefNo: '26AWRD000000009', contractingDataDetails: { contractingMembersDataList: [{ name: 'ΔΟΚΙΜΗ Α.Ε.' }] }, objectDetailsList: [{ quantity: qty, costWithoutVAT: cost, shortDescription: desc, cpvs: [{ key: '15831200-4' }], unitType: { value: 'Κιλά' } }], ...extra });
const db = () => { const d = open(':memory:'); store(d)([k('26SYMV1', 'Ζάχαρη λευκή 1 κιλό', 100, 90), k('26SYMV2', 'ΖΑΧΑΡΗ ΛΕΥΚΗ 1KG', 50, 50), k('26SYMV3', 'Ζάχαρη άχνη με μίξερ', 1, 80), k('26SYMV4', 'Χαρτί Α4', 10, 25)]); index(d); return d; };
const PLAN = { ok: true, name: { el: 'Ζάχαρη 1 kg', en: 'Sugar 1 kg' }, unit: { el: 'κιλό', en: 'kilo' }, cat: 'food', kind: 'spec', vat: 13, words: [['ΖΑΧΑΡ']], cpv: ['15'], low: .5, high: 3, query: 'ζάχαρη 1 kg' };
const SHOP = 'https://www.example.gr/p/zachari', found = (...urls) => ({ type: 'web_search_tool_result', tool_use_id: 's', content: urls.map(url => ({ type: 'web_search_result', url, title: 't', encrypted_content: 'x', page_age: null })) });

test('search finds words whatever keyboard they were typed on, and keeps the award number', () => {
  const d = db(); assert.equal(find(d, [['ζαχαρη']]).length, 3); assert.equal(find(d, [['A4']])[0].adam, '26SYMV4'); assert.equal(find(d, [['Α4']])[0].award, '26AWRD000000009');
  assert.equal(find(d, [['ΖΑΧΑΡ']], { cpv: ['30'] }).length, 0); assert.equal(query([['" OR *'], ['--']]), '("OR"*)'); assert.equal(index(d), 0); });
test('import windows cover every day once', () => { const w = windows('2026-01-05', '2026-02-02', 7); assert.deepEqual(w[0], ['2026-01-05', '2026-01-11']); assert.deepEqual(w.at(-1), ['2026-02-02', '2026-02-02']); });
test('Diavgeia rows keep companies and leave out private people', () => {
  const d = name => row({ ada: 'Α', decisionTypeId: 'Δ.1', issueDate: 1767225600000, organizationId: 1, subject: 's', extraFieldValues: { person: [{ afm: '1', name }], awardAmount: { amount: 5 }, cpv: ['15831200-4'] } });
  assert.ok(JSON.stringify(d('ΔΟΚΙΜΗ Α.Ε.')).includes('ΔΟΚΙΜΗ')); assert.ok(!JSON.stringify(d('ΠΑΠΑΔΟΠΟΥΛΟΣ ΓΕΩΡΓΙΟΣ')).includes('ΠΑΠΑΔ')); });

test('a new product: lines are judged, prices need a page that was really found, and the build shows both', async () => {
  const m = await mock([{ json: PLAN }, { json: { lines: [{ i: 0, per: 1 }, { i: 1, per: 1 }, { i: 99, per: 1 }] } },
    { searches: 2, content: [found(SHOP), { type: 'text', text: JSON.stringify({ prices: [{ store: 'S', title: 'A', price: 1.1, url: SHOP + '/' }, { store: 'Made up', title: 'B', price: 1, url: 'https://invented.gr/x' }, { store: 'S', title: 'typo', price: 110, url: SHOP }] }) }] }]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-')), file = path.join(dir, 'auto.json'), d = db(), steps = [];
  const r = await run('add', 'ζάχαρη', { client: m.client, db: d, file, rebuild: () => {}, say: s => steps.push(s) }); m.close();
  assert.equal(r.buys, 2); assert.equal(r.shops, 1); assert.deepEqual(steps, ['plan', 'contracts', 'judge', 'shops', 'build']);
  const auto = JSON.parse(fs.readFileSync(file)); assert.equal(auto.retail[r.id].prices[0].store, 'S'); assert.ok(auto.runs[0].spent > 0);
  const rows = d.prepare('SELECT l.*, l.descr desc, c.date, c.org, c.supplier, c.ada, c.award FROM line l JOIN contract c USING(adam)').all();
  const p = build({ rows, catalog: { products: [] }, auto }).products[0]; assert.equal(p.gov.n, 2); assert.equal(p.gov.mid, 1.08); assert.equal(p.ref, 1.1); assert.ok(p.auto);
  assert.equal(m.seen[2].tools[0].name, 'web_search'); assert.equal(m.seen[0].tools, undefined); assert.equal(m.seen[0].tool_choice, undefined);
});
test('an exact model is stored only with a price read in its signed contract', async () => {
  const plan = { ...PLAN, kind: 'exact' }, m = await mock([{ json: plan }, { json: { lines: [{ i: 0, per: 1 }] } }, { json: { found: true, net: .8, quantity: 100, quote: 'τιμή 0,80', note: { el: '', en: '' } } }, { json: { prices: [] } }]);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'auto-')), 'a.json'); await run('add', 'x', { client: m.client, db: db(), file, rebuild: () => {}, getPdf: async () => Buffer.from('%PDF-1') }); m.close();
  const a = JSON.parse(fs.readFileSync(file)); assert.equal(a.verified[0].net, .8); assert.equal(m.seen[2].messages[0].content[0].type, 'document');
});
test('a paused search is resumed with the same content', async () => {
  const m = await mock([{ stop: 'pause_turn', content: [found(SHOP)] }, { json: { prices: [] } }]); const r = await makeClaude({ client: m.client }).ask({ prompt: 'x', schema: T.shops.schema, search: 3 }); m.close();
  assert.deepEqual(r.urls, [SHOP]); assert.equal(m.seen[1].messages.length, 2); assert.equal(m.seen[1].messages[1].role, 'assistant'); });
test('the budget stops further calls, and declined or cut-off answers are never used', async () => {
  const m = await mock([{ json: {} }, { stop: 'refusal', content: [] }, { stop: 'schema_enforcement_failed', json: { prices: [] } }]);
  const a = makeClaude({ client: m.client, budget: .02 }); await a.ask({ prompt: 'x', schema: {} }); assert.equal(Math.round(a.meter.spent * 1000), 24); await assert.rejects(a.ask({ prompt: 'x', schema: {} }), OverBudget);
  const b = makeClaude({ client: m.client }); await assert.rejects(b.ask({ prompt: 'x', schema: {} }), Unusable); await assert.rejects(b.ask({ prompt: 'x', schema: {} }), Unusable); m.close(); });

test('only the site itself can use the local API', async () => {
  const g = h => ({ method: 'GET', headers: { host: 'localhost:8080', ...h } }), p = h => ({ method: 'POST', headers: { host: 'localhost:8080', 'content-type': 'application/json', ...h } });
  assert.ok(own(g({}), 8080)); assert.ok(own(p({ origin: 'http://localhost:8080' }), 8080));
  assert.ok(!own(g({ host: 'evil.gr' }), 8080)); assert.ok(!own(g({ 'sec-fetch-site': 'cross-site' }), 8080)); assert.ok(!own(p({ origin: 'https://evil.gr' }), 8080)); assert.ok(!own(p({}), 8080)); assert.ok(!own(p({ origin: 'http://localhost:8080', 'content-type': 'text/plain' }), 8080));
});
test('status never contains the key; files outside the site are not served', async () => {
  const old = process.env.ANTHROPIC_API_KEY; process.env.ANTHROPIC_API_KEY = 'sk-ant-SECRET-SECRET-SECRET-1'; const s = http.createServer(handler(db(), () => s.address().port)); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); const at = `http://localhost:${s.address().port}`;
  try {
    const t = await (await fetch(at + '/api/status')).text(); assert.ok(JSON.parse(t).key); assert.ok(!t.includes('SECRET'));
    const get = p => new Promise(ok => http.get({ host: '127.0.0.1', port: s.address().port, path: p, headers: { host: `localhost:${s.address().port}` } }, r => { r.resume(); ok(r.statusCode); })); assert.equal(await get('/..%2f.env'), 404); assert.equal(await get('/../package.json'), 404); assert.equal(await get('/'), 200);
    const bad = await fetch(at + '/api/settings', { method: 'POST', headers: { 'content-type': 'application/json', origin: at }, body: '{"apiKey":"hello"}' }); assert.equal(bad.status, 400);
  } finally { s.closeAllConnections(); s.close(); if (old === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = old; }
});
