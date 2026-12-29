// Claude inside the hosted page: the viewer's own Claude account answers, so there is no API key to enter.
import * as T from './tasks.js';
import { find } from './lines.js';
const fail = why => Object.assign(new Error(why), { why });
const json = s => { const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch { throw fail('other'); } };
export async function connect() {
  if (!window.claude?.use) return null;
  const [sample, db] = await Promise.all(['sample', 'db'].map(n => window.claude.use(n).catch(() => null))); if (!sample) return { db };
  const web = await sample.limits().then(l => !!l.webSearch).catch(() => false);
  /** Asks one question. `urls` are the pages the search really returned. */
  async function ask(task, prompt, search) {
    const text = `${prompt}\n\nReply with one JSON object and nothing else. It must match this JSON schema:\n${JSON.stringify(task.schema)}`;
    try { const r = await sample(text, search ? { webSearch: true, cache: false } : {}); if (r.truncated) throw fail('other'); return { value: json(r.text), urls: (r.sources || []).map(s => s.url) }; }
    catch (e) { throw e.why ? e : fail({ not_granted: 'denied', rate_limited: 'rate' }[e.code] || 'other'); }
  }
  const today = () => new Date().toISOString().slice(0, 10);
  async function shops(p) { if (!web) throw fail('websearch'); const { value, urls } = await ask(T.shops, T.shops.prompt(p, today()), true); return T.shops.check(value, p, urls, today()); }
  async function keep(path, data) { if (!db) return false; try { await db.doc(path).set(JSON.parse(JSON.stringify(data))); return true; } catch { return false; } }
  return {
    db, web, shops, keep,
    async add(q, have, say) {
      say('plan'); const p = T.plan.check((await ask(T.plan, T.plan.prompt(q))).value); if (!p) throw fail('vague');
      if (have.some(x => x.name.el === p.name.el)) throw fail('exists');
      say('contracts'); const { lines } = await find(p.words, 100); if (!lines.length) throw fail('none');
      say('judge'); const { value } = await ask(T.judge, T.judge.prompt(p, lines.map((l, i) => [i, l.desc, l.unit, l.q, l.net])));
      const buys = (T.judge.check(value, lines.length) || []).map(x => { const l = lines[x.i], net = l.net / x.per; return { d: l.d, org: l.org, sup: null, desc: l.desc, q: l.q * x.per, net, gross: Math.round(net * (100 + p.vat)) / 100, adam: l.adam, ada: l.ada ? [{ id: l.ada, t: null }] : [], ok: false }; }).filter(b => b.gross >= p.low && b.gross <= p.high);
      if (!buys.length) throw fail('none');
      say('shops'); const id = 'c-' + Date.now().toString(36), base = { id, cat: p.cat, kind: p.kind, name: p.name, unit: p.unit, vat: p.vat, q: p.query, low: p.low, high: p.high, auto: true };
      let found = []; try { found = await shops(base); } catch (e) { if (e.why !== 'websearch') throw e; }
      const c = T.compare(p.kind, buys, found, true); if (!c.gov.n) throw fail('none');
      say('build'); const product = { ...base, ...c }; return { product, saved: await keep(`products/${id}`, product) };
    },
  };
}
