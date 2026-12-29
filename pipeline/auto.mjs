// Lets Claude add products, keep shop prices current and check signed contracts.
//   node pipeline/auto.mjs add "Ζάχαρη 1 kg"      one product
//   node pipeline/auto.mjs prices paper-a4         shop prices for one product
//   node pipeline/auto.mjs refresh                 shop prices older than 7 days, and new purchases
//   node pipeline/auto.mjs discover 5               let Claude pick common purchases that are missing
//   Options: --budget=1 (dollars; the run stops there)
import fs from 'node:fs';
import * as T from '../site/tasks.js';
import { open } from './db.mjs';
import { index, find } from './search.mjs';
import { makeClaude, explain, Unusable } from './claude.mjs';
import { pdf } from './http.mjs';
import { round } from './prices.mjs';
import { buildSite } from './build.mjs';
const FILE = 'data/auto.json', DAY = 864e5, today = () => new Date().toISOString().slice(0, 10);
const PDF = adam => `https://cerpp.eprocurement.gov.gr/khmdhs-opendata/contract/attachment/${encodeURIComponent(adam)}`;
export const load = (file = FILE) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { products: [], retail: {}, verified: [], runs: [] });
export const save = (s, file = FILE) => { fs.writeFileSync(file + '.tmp', JSON.stringify(s, null, 1)); fs.renameSync(file + '.tmp', file); };
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

/** Asks Claude which lines really are the product, in batches, and drops prices outside the plausible range. */
export async function pick(ai, p, rows) {
  const out = [];
  for (let k = 0; k < rows.length; k += 120) {
    const part = rows.slice(k, k + 120);
    const { value } = await ai.ask({ prompt: T.judge.prompt(p, part.map((r, i) => [i, r.descr, r.unit, r.qty, round(r.net)])), schema: T.judge.schema, effort: 'low' });
    for (const x of T.judge.check(value, part.length) || []) { const r = part[x.i], gross = r.net / x.per * (1 + p.vat / 100); if (gross >= p.low && gross <= p.high) out.push({ adam: r.adam, n: r.n, per: x.per }); }
  }
  return out;
}
export async function prices(ai, p) {
  const { value, urls } = await ai.ask({ prompt: T.shops.prompt(p, today()), schema: T.shops.schema, search: 6 });
  return T.shops.check(value, p, urls, today());
}
/** A single-model price is shown only after its signed contract has been read. Reads the newest few. */
async function verify(ai, s, p, rows, say, getPdf, most = 3) {
  for (const b of p.buys.filter(b => !s.verified.some(v => v.product === p.id && v.adam === b.adam)).slice(0, most)) {
    say('contract', b.adam); const file = await getPdf(PDF(b.adam)); if (!file) continue;
    const r = rows.find(r => r.adam === b.adam && r.n === b.n);
    const { value } = await ai.ask({ prompt: T.contract.prompt(p, r?.descr), schema: T.contract.schema, pdf: file }); const c = T.contract.check(value);
    if (c) s.verified.push({ product: p.id, adam: b.adam, net: c.net, quote: String(c.quote).slice(0, 300), by: 'claude', ...(c.note?.el && c.note?.en ? { note: c.note } : {}) });
  }
}

export async function add(q, { ai, db, s, have = [], say = () => {}, getPdf = pdf }) {
  say('plan'); const p = T.plan.check((await ai.ask({ prompt: T.plan.prompt(q), schema: T.plan.schema, effort: 'low' })).value);
  if (!p) return { why: 'vague' };
  let id = 'c-' + (slug(p.name.en) || Date.now().toString(36)); if ([...have, ...s.products].some(x => x.id === id || x.name.el === p.name.el)) return { why: 'exists', id };
  say('contracts'); const rows = find(db, p.words, { cpv: p.cpv, limit: 360 });
  const product = { id, cat: p.cat, kind: p.kind, name: p.name, unit: p.unit, vat: p.vat, q: p.query, words: p.words, cpv: p.cpv, low: p.low, high: p.high, auto: true, added: today(), buys: [] };
  if (rows.length) { say('judge', rows.length); product.buys = await pick(ai, product, rows); }
  if (!product.buys.length) return { why: 'none' };
  if (p.kind === 'exact') await verify(ai, s, product, rows, say, getPdf);
  say('shops'); const found = await prices(ai, product);
  product.checked = rows[0]?.date || today(); s.products.push(product); s.retail[id] = { at: today(), prices: found };
  return { id, buys: product.buys.length, shops: found.length };
}

export async function reprice(id, { ai, s, catalog, say = () => {} }) {
  const p = [...catalog, ...s.products].find(p => p.id === id); if (!p) return { why: 'none' };
  say('shops', p.name.el); const found = await prices(ai, { low: p.range?.[0], high: p.range?.[1], ...p }); if (!found.length) return { id, why: 'noprice' };
  s.retail[id] = { at: today(), prices: found }; return { id, shops: found.length };
}
/** New purchases for automatic products, and shop prices for every product whose prices are older than `days`. */
export async function refresh({ ai, db, s, catalog, days = 7, say = () => {}, getPdf = pdf }) {
  let updated = 0;
  for (const p of s.products) {
    const known = new Set(p.buys.map(b => `${b.adam} ${b.n}`)), rows = find(db, p.words, { cpv: p.cpv, limit: 360 }).filter(r => r.date > p.checked && !known.has(`${r.adam} ${r.n}`));
    if (!rows.length) continue; say('judge', p.name.el); p.buys.push(...await pick(ai, p, rows)); p.checked = rows[0].date; updated++;
    if (p.kind === 'exact') await verify(ai, s, p, rows, say, getPdf);
  }
  const age = p => s.retail[p.id]?.at || '0';
  for (const p of [...catalog, ...s.products].filter(p => Date.now() - new Date(age(p)) > days * DAY).sort((a, b) => age(a).localeCompare(age(b)))) {
    say('shops', p.name.el);
    try { const found = await prices(ai, { low: p.range?.[0], high: p.range?.[1], ...p }); if (found.length) { s.retail[p.id] = { at: today(), prices: found }; updated++; } }
    catch (e) { if (!(e instanceof Unusable)) throw e; }
  }
  return { updated };
}
export async function discover(n, ctx) {
  const { ai, db, s, catalog, say = () => {} } = ctx; say('ideas');
  const rows = db.prepare(`SELECT l.descr d, count(DISTINCT l.adam) c, avg(l.net) m FROM line l WHERE l.lump=0 AND l.net BETWEEN 0.2 AND 1500 AND substr(l.cpv,1,2) IN ('03','09','15','19','22','24','30','31','32','33','39','42','44') AND length(l.descr) BETWEEN 8 AND 90 GROUP BY l.descr HAVING c>=4 ORDER BY c DESC LIMIT 400`).all();
  const have = [...catalog, ...s.products].map(p => p.name.el), out = [];
  const { value } = await ai.ask({ prompt: T.ideas.prompt(have, rows.map(r => [r.d, r.c, round(r.m)]), n), schema: T.ideas.schema, effort: 'low' });
  for (const q of T.ideas.check(value, n)) { say('product', q); try { out.push({ q, ...await add(q, { ...ctx, have: catalog }) }); save(s, ctx.file); } catch (e) { if (!(e instanceof Unusable)) throw e; out.push({ q, why: 'other' }); } }
  return { added: out.filter(x => x.id && !x.why).length, tried: out };
}

/** Runs one job, keeps whatever was finished even if the budget runs out, and rebuilds the site's data. */
export async function run(job, arg, { apiKey, budget = 1, model, client, db = open(), say = () => {}, getPdf, file = FILE, rebuild = buildSite } = {}) {
  const s = load(file), catalog = JSON.parse(fs.readFileSync('catalog.json', 'utf8')).products, ai = makeClaude({ apiKey, budget, model, client });
  const ctx = { ai, db, s, catalog, say, file, ...(getPdf && { getPdf }) }; let result;
  index(db);
  try { result = job === 'add' ? await add(arg, { ...ctx, have: catalog }) : job === 'prices' ? await reprice(arg, ctx) : job === 'refresh' ? await refresh(ctx) : await discover(+arg || 5, ctx); }
  catch (e) { result = { why: explain(e) }; if (result.why === 'other') console.error(e); }
  s.runs = [...(s.runs || []), { at: new Date().toISOString(), job, arg: arg ?? null, spent: round(ai.meter.spent * 100) / 100, searches: ai.meter.searches, ...result, tried: undefined }].slice(-100);
  save(s, file); say('build'); await rebuild(db); return { ...result, spent: ai.meter.spent, searches: ai.meter.searches };
}

if (import.meta.main ?? process.argv[1]?.endsWith('auto.mjs')) {
  const [job, ...rest] = process.argv.slice(2), o = Object.fromEntries(rest.filter(x => x.startsWith('--')).map(x => x.slice(2).split('='))), text = rest.filter(x => !x.startsWith('--')).join(' '), machine = 'json' in o;
  if (!['add', 'prices', 'refresh', 'discover'].includes(job) || (['add', 'prices'].includes(job) && !text)) { console.log('Usage: auto.mjs add "product" | prices ID | refresh | discover 5   [--budget=1]'); process.exit(1); }
  if (!process.env.ANTHROPIC_API_KEY && fs.existsSync('.env')) process.loadEnvFile('.env');
  const say = (step, detail) => console.log(machine ? JSON.stringify({ step, detail }) : `  ${step}${detail ? ': ' + detail : ''}`);
  const result = await run(job, text || undefined, { budget: o.budget === undefined ? 1 : +o.budget, say });
  console.log(machine ? JSON.stringify({ result }) : JSON.stringify(result, null, 1)); if (result.why) process.exitCode = 1;
}
