// Polite HTTP: requests to a host are spaced out, honours Retry-After and robots.txt.
import { spawn } from 'node:child_process';
const UA = 'poso-kostizei/0.2 (price transparency; reads public pages at low rate)';
const last = new Map();
const robots = new Map();
const sleep = ms => new Promise(r => setTimeout(r, ms));

// curl is used because Node's fetch ignores HTTPS_PROXY; arguments are passed as an array, never through a shell.
function curl(url, { method = 'GET', headers = {}, body } = {}) {
  const args = ['-sS', '-L', '--compressed', '-m', '60', '-X', method, '-A', UA, '-w', '\n%{http_code} %header{retry-after}', '--proto', '=https', '--proto-redir', '=https'];
  for (const [k, v] of Object.entries(headers)) args.push('-H', `${k}: ${v}`);
  if (body) args.push('--data-binary', '@-');
  args.push('--', url);
  return new Promise((ok, bad) => {
    const p = spawn('curl', args); const out = []; let err = '';
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => (err += d));
    p.on('error', bad);
    p.on('close', code => {
      if (code) return bad(new Error(err.trim() || `curl exit ${code}`));
      const s = Buffer.concat(out).toString('utf8'); const i = s.lastIndexOf('\n');
      const [status, retry] = s.slice(i + 1).split(' ');
      ok({ status: +status, retryAfter: +retry || 0, text: s.slice(0, i) });
    });
    p.stdin.on('error', () => {}); p.stdin.end(body || '');
  });
}

/**
 * Requests to one host share a queue `gap` ms apart. When the host pushes back (429, 5xx or a dropped connection),
 * everyone waiting on it stops for the same cool-down, which doubles up to five minutes and resets on the next success
 * (`flat` keeps it constant, for hosts whose refusals are known to be brief).
 */
const strikes = new Map();
export async function request(url, opts = {}) {
  const host = new URL(url).host, gap = opts.gap ?? 250, tries = opts.tries ?? 4;
  for (let attempt = 1; ; attempt++) {
    const slot = Math.max(Date.now(), (last.get(host) || 0) + gap); last.set(host, slot);
    await sleep(slot - Date.now());
    let r, err; try { r = await curl(url, opts); } catch (e) { err = e; }
    if (r && r.status !== 429 && r.status < 500) { strikes.delete(host); return r; }
    if (attempt >= tries) { if (err) throw err; return r; }
    const n = strikes.get(host) || 0; const wait = (r?.retryAfter || (opts.flat ? opts.cool : Math.min(300, (opts.cool ?? 5) * 2 ** Math.min(n, 6)))) * 1000;
    if (Date.now() + wait > (last.get(host) || 0)) { last.set(host, Date.now() + wait); strikes.set(host, n + 1); if (opts.log) console.log(`  ${host} said ${r?.status ?? 'nothing'}; pausing ${Math.round(wait / 1000)} s`); }
  }
}

/** A PDF as a Buffer, or null. Separate from request(), which decodes text. */
export async function pdf(url, { gap = 15000, max = 20e6 } = {}) {
  const host = new URL(url).host, slot = Math.max(Date.now(), (last.get(host) || 0) + gap); last.set(host, slot);
  await sleep(slot - Date.now());
  return new Promise(ok => {
    const p = spawn('curl', ['-sSf', '-L', '-m', '90', '-A', UA, '--proto', '=https', '--proto-redir', '=https', '--max-filesize', String(max), '--', url]); const parts = []; let n = 0;
    p.stdout.on('data', d => { n += d.length; if (n > max) p.kill(); else parts.push(d); }); p.stderr.resume(); p.on('error', () => ok(null));
    p.on('close', code => { const b = Buffer.concat(parts); ok(code === 0 && b.subarray(0, 4).toString() === '%PDF' ? b : null); });
  });
}

/** Longest-match robots.txt evaluation for our agent ("*" group unless we are named). */
export function parseRobots(text) {
  const groups = []; let cur = null, open = false;
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2];
    if (k === 'user-agent') { if (!open) { cur = { agents: [], rules: [] }; groups.push(cur); open = true; } cur.agents.push(v.toLowerCase()); }
    else { open = false; if (cur && (k === 'allow' || k === 'disallow') && v) cur.rules.push([k === 'allow', v]); }
  }
  const mine = groups.filter(g => g.agents.includes('poso-kostizei'));
  const rules = (mine.length ? mine : groups.filter(g => g.agents.includes('*'))).flatMap(g => g.rules);
  return path => {
    let best = [true, -1];
    for (const [allow, pat] of rules) {
      const re = new RegExp('^' + pat.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$$/, '$'));
      if (re.test(path) && (pat.length > best[1] || (pat.length === best[1] && allow))) best = [allow, pat.length];
    }
    return best[0];
  };
}
export async function allowed(url) {
  const u = new URL(url);
  if (!robots.has(u.origin)) {
    const r = await request(u.origin + '/robots.txt');
    // 404 = no rules; anything else that isn't a 200 means we do not know, so stay out.
    robots.set(u.origin, r.status === 200 ? parseRobots(r.text) : () => r.status === 404);
  }
  return robots.get(u.origin)(u.pathname + u.search);
}
