// The site plus a small local API, so an API key can be entered once and Claude can add data. Listens on this computer only.
//   npm start            http://localhost:8080   (PORT=… to change)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import Anthropic from '@anthropic-ai/sdk';
import { open } from './db.mjs';
import { index } from './search.mjs';
import { load } from './auto.mjs';
import { explain } from './claude.mjs';
import { round } from './prices.mjs';
const PORT = +process.env.PORT || 8080, SITE = path.resolve('site'), ENV = '.env', SETTINGS = 'data/settings.json';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const MODELS = ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'];

export const settings = () => ({ auto: false, budget: 1, model: MODELS[0], ...(fs.existsSync(SETTINGS) ? JSON.parse(fs.readFileSync(SETTINGS, 'utf8')) : {}) });
const readKey = () => (fs.existsSync(ENV) && fs.readFileSync(ENV, 'utf8').match(/^ANTHROPIC_API_KEY=(.+)$/m)?.[1].trim()) || process.env.ANTHROPIC_API_KEY || null;
const signedIn = () => fs.existsSync(path.join(os.homedir(), '.config/anthropic')); // `ant auth login`
/** Stored in .env, readable only by this user, and never sent back to the page. */
function writeKey(key) {
  const rest = (fs.existsSync(ENV) ? fs.readFileSync(ENV, 'utf8') : '').split('\n').filter(l => l && !l.startsWith('ANTHROPIC_API_KEY='));
  fs.writeFileSync(ENV, [...rest, ...(key ? [`ANTHROPIC_API_KEY=${key}`] : [])].join('\n') + '\n', { mode: 0o600 }); fs.chmodSync(ENV, 0o600);
}
const spentToday = () => { const d = new Date().toISOString().slice(0, 10); return round((load().runs || []).filter(r => r.at.startsWith(d)).reduce((s, r) => s + (r.spent || 0), 0)); };

let job = null, last = null, count = 0; // one at a time; `last` is the newest finished one, kept so the page can still read its result once another has started
const running = new Set();
/** Runs a pipeline script on its own, so a long job never blocks the page. Only the scripts named here can be started. */
function child(args, onLine) {
  const key = readKey(), env = { ...process.env, CLAUDE_MODEL: settings().model, ...(key && { ANTHROPIC_API_KEY: key }) };
  return new Promise(ok => { const p = spawn(process.execPath, ['--no-warnings', ...args], { env, stdio: ['ignore', 'pipe', 'inherit'] }); running.add(p); let buf = '';
    p.stdout.on('data', d => { buf += d; const l = buf.split('\n'); buf = l.pop(); l.filter(Boolean).forEach(onLine); }); p.on('close', c => { running.delete(p); ok(c); }); p.on('error', () => ok(1)); });
}
async function work(kind, arg) {
  const left = Math.max(0, settings().budget - spentToday());
  job = { n: ++count, kind, arg: arg ?? null, step: 'start', detail: null, at: Date.now(), done: false, result: null };
  if (left < .01) { last = Object.assign(job, { done: true, result: { why: 'budget' } }); return; }
  const line = l => { try { const j = JSON.parse(l); if (j.step) { job.step = j.step; job.detail = j.detail ?? null; } if (j.result) job.result = j.result; } catch {} };
  await child(['pipeline/auto.mjs', kind, ...(arg ? [String(arg)] : []), `--budget=${left}`, '--json'], line);
  job.done = true; job.result ||= { why: 'other' }; last = job;
}
const say = s => { job = { n: ++count, kind: 'auto', arg: null, step: s, detail: null, at: Date.now(), done: false, result: null }; };
/** The daily round: new register entries, then prices that have gone stale, then a few new products. */
async function daily() {
  if (!settings().auto || (job && !job.done) || !(readKey() || signedIn())) return;
  const last = (load().runs || []).filter(r => r.job === 'refresh').at(-1)?.at; if (last && Date.now() - new Date(last) < 20 * 36e5) return;
  say('import'); const from = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10);
  await Promise.all([child(['pipeline/kimdis-import.mjs', `--from=${from}`], () => {}), child(['pipeline/diavgeia-import.mjs', `--from=${from}`], () => {})]);
  await child(['pipeline/shards.mjs'], () => {}); await work('refresh'); await work('discover', 3);
}

const json = (res, code, x) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(x)); };
const body = req => new Promise((ok, bad) => { let s = ''; req.on('data', d => { s += d; if (s.length > 1e4) { bad(new Error('too large')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { bad(e); } }); });
const status = () => { const s = settings(); return { server: true, key: !!readKey() || signedIn(), ...s, models: MODELS, spent: spentToday(), job, last, runs: (load().runs || []).slice(-8).reverse() }; };

/** Another website open in the same browser must not be able to use this API, so the host and origin have to be this server's own. */
export function own(req, port) {
  const hosts = [`localhost:${port}`, `127.0.0.1:${port}`]; if (!hosts.includes(req.headers.host)) return false;
  return req.method === 'GET' ? !['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']) || req.headers['sec-fetch-mode'] === 'navigate' : hosts.some(h => req.headers.origin === `http://${h}`) && /^application\/json/.test(req.headers['content-type'] || '');
}
export function handler(db, port) {
  return async (req, res) => {
    try {
      if (!own(req, port())) return json(res, 403, { error: 'forbidden' });
      const u = new URL(req.url, 'http://localhost'), p = decodeURIComponent(u.pathname);
      if (p === '/api/status') return json(res, 200, status());
      if (req.method === 'POST' && p === '/api/settings') {
        const b = await body(req), s = settings();
        if (typeof b.apiKey === 'string') {
          const k = b.apiKey.trim(); if (k && !/^sk-ant-[\w-]{20,300}$/.test(k)) return json(res, 400, { why: 'key' });
          // Reading a model's description is free and shows at once whether the key works.
          if (k) try { await new Anthropic({ apiKey: k, maxRetries: 1, timeout: 15000 }).models.retrieve(s.model); } catch (e) { return json(res, 400, { why: explain(e) }); }
          writeKey(k);
        }
        if (typeof b.auto === 'boolean') s.auto = b.auto; if (b.budget >= 0 && b.budget <= 100) s.budget = round(+b.budget); if (MODELS.includes(b.model)) s.model = b.model;
        fs.mkdirSync('data', { recursive: true }); fs.writeFileSync(SETTINGS, JSON.stringify(s)); return json(res, 200, status());
      }
      if (req.method === 'POST' && p === '/api/jobs') {
        const b = await body(req); if (job && !job.done) return json(res, 409, { why: 'busy' }); if (!readKey() && !signedIn()) return json(res, 400, { why: 'nokey' });
        const arg = ['add', 'prices'].includes(b.job) ? String(b.arg || '').trim().slice(0, 120).replace(/^-+/, '') : b.job === 'discover' ? String(Math.min(10, Math.max(1, +b.arg || 3))) : undefined;
        if (!['add', 'prices', 'refresh', 'discover'].includes(b.job) || (arg !== undefined && b.job !== 'discover' && arg.length < 3)) return json(res, 400, { why: 'vague' });
        work(b.job, arg).catch(e => { console.error(e.message); if (job) job.done = true; }); return json(res, 202, status());
      }
      if (req.method !== 'GET') return json(res, 405, { error: 'method' });
      const f = path.join(SITE, p === '/' ? 'index.html' : p); if (!f.startsWith(SITE + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return json(res, 404, { error: 'not found' });
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }); fs.createReadStream(f).pipe(res);
    } catch (e) { console.error(e.message); if (!res.headersSent) json(res, 400, { error: 'bad request' }); }
  };
}
if (import.meta.main ?? process.argv[1]?.endsWith('serve.mjs')) {
  const db = open(); index(db);
  const server = http.createServer(handler(db, () => server.address().port)).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${server.address().port}`));
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { running.forEach(p => p.kill()); process.exit(); });
  setTimeout(() => daily().catch(console.error), 5000); setInterval(() => daily().catch(console.error), 36e5);
}
