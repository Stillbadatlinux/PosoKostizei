// Purchases + catalogue + shop prices → site/data.json
import fs from 'node:fs';
import { round, isCompany, vatOf, quantile } from './prices.mjs';
import { both, norm } from './text.mjs';
import { flatten } from './kimdis-import.mjs';
import { CATS, compare } from '../site/tasks.js';
const read = (f, d) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d);
const PLURAL = /ΠΡΟΜΗΘΕΙΑ|ΔΙΑΦΟΡ|ΕΙΔΗ|ΕΙΔΩΝ|ΥΠΟΛΟΓΙΣΤ(ΕΣ|ΩΝ)|ΟΘΟΝ(ΕΣ|ΩΝ)|ΕΚΤΥΠΩΤ(ΕΣ|ΩΝ)|ΚΛΙΜΑΤΙΣΤΙΚ(Α|ΩΝ)|ΤΗΛΕΟΡΑΣΕ|ΚΑΙ ΛΟΙΠ|LAPTOPS|TABLETS|\d+ ?(ΤΕΜ|ΤΜΧ)/;

const compiled = new Map();
const re = s => compiled.get(s) || compiled.set(s, new RegExp(s)).get(s);
export function match(product, line, t = both(line.desc)) {
  if (!product.must.every(r => re(r).test(t)) || (product.not || []).some(r => re(r).test(t))) return null;
  if (product.since && !(line.date >= product.since)) return null; // fuel prices move, so only contracts from the same months as the pump prices count
  if (product.len && line.desc.length > product.len) return null; // a long description usually lists several things
  // Goods sold by weight need a line that is priced per kilo, or that names the pack.
  if (product.by && !(re(product.by.unit).test(norm(line.unit)) || (product.by.desc && re(product.by.desc).test(t)))) return null;
  if (line.lump && PLURAL.test(t)) return null;
  if (/ΥΠΗΡΕΣΙΑ|ΕΡΓΟ|ΜΕΛΕΤΗ/.test(norm(line.unit))) return null; // labour, not goods
  const vat = vatOf(product);
  // Paper is recorded by the ream or by the 5-ream box; `pack` rescales a stated pack to one unit.
  let net = line.net, qty = line.qty;
  if (product.pack && (re(product.pack.re).test(t) || re(product.pack.re).test(both(line.unit)))) { net /= product.pack.size; qty *= product.pack.size; }
  return net * vat >= product.range[0] && net * vat <= product.range[1] ? { net, qty } : null;
}
/** Contracts as downloaded → the flat rows the build works on. */
export const rowsOf = contracts => contracts.flatMap(c => {
  const f = flatten(c); if (!f) return []; const [adam, date, org, supplier, , , ada, award] = f.contract;
  return f.lines.map(l => ({ adam, date, org, supplier, ada, award, n: l[1], cpv: l[2], desc: l[3], unit: l[4], qty: l[5], net: l[6], lump: !!l[7] }));
});

const days = (a, b) => Math.abs(new Date(a) - new Date(b));
/** Middle of the shop prices that applied around the time of each purchase. */
export const nearest = (buys, shops) => round(quantile(buys.map(b => shops.reduce((m, s) => (days(s.at, b.d) < days(m.at, b.d) ? s : m)).price), .5));
/**
 * `verified` holds what was read in the signed contract: { product, adam, net, pack?, note? }. It overrides the register,
 * whose lines often fold extras (toner, warranty) into one figure. `auto` holds products Claude added, with the lines it accepted.
 * `decide(row)` returns the Diavgeia decisions behind a purchase.
 */
export function build({ contracts, rows = rowsOf(contracts || []), catalog, retail = [], auto = {}, verified = [], signed = [], period = {}, stats = {}, decide = r => (r.ada || '').split(' ').filter(Boolean).map(id => ({ id, t: null })) }) {
  const all = [...verified, ...(auto.verified || [])], extra = auto.products || [], seen = (id, adam) => all.find(v => v.product === id && v.adam === adam);
  const buys = Object.fromEntries([...catalog.products, ...extra].map(p => [p.id, []])); let withheld = 0;
  const put = (p, r, m) => {
    const v = seen(p.id, r.adam); if (v) m = { net: v.net, qty: r.qty * (v.pack ?? 1) };
    buys[p.id].push({ d: r.date, org: r.org, sup: isCompany(r.supplier) ? r.supplier : null, desc: r.desc.slice(0, 160), q: round(m.qty), net: round(m.net), gross: round(m.net * vatOf(p)), adam: r.adam, ada: decide(r), ok: !!v, ...(v?.by && { by: v.by }), ...(v?.note && { note: v.note }) });
  };
  for (const r of rows) {
    const t = both(r.desc);
    for (const p of catalog.products) {
      if (p.signed) continue;
      const m = match(p, r, t); if (!m && !(seen(p.id, r.adam) && match({ ...p, range: [0, Infinity] }, r, t))) continue;
      put(p, r, m); break; // first catalogue entry wins, so exact models are listed before general specs
    }
  }
  if (extra.length) { const at = new Map(rows.map(r => [`${r.adam} ${r.n}`, r])); for (const p of extra) for (const b of p.buys) { const r = at.get(`${b.adam} ${b.n}`); if (r) put(p, r, { net: r.net / b.per, qty: r.qty * b.per }); } }

  // Vehicles and leases: the register seldom names the model, so these come only from contracts we opened and read.
  for (const { product, ...s } of signed) buys[product].push({ d: s.date, org: s.org, sup: s.supplier, desc: s.desc, q: s.qty, net: round(s.net), gross: round(s.net * 1.24), adam: s.adam, ada: decide(s), ok: true, note: s.note });

  const products = [...catalog.products, ...extra].map(p => {
    const { id, cat, name, unit, kind, q, vat = 24, note } = p;
    const fresh = auto.retail?.[id]?.prices, shops = (fresh?.length ? fresh : retail.filter(r => r.product === id)).map(({ product, ...r }) => r);
    const { held, ...c } = compare(kind, buys[id], shops); withheld += held;
    // A price that moves week by week: each contract is set against the shop price nearest its own date.
    if (p.since && shops.length) c.ref = nearest(c.buys, shops);
    return { id, cat, name, unit, kind, q, vat, note, ...(p.auto && { auto: true }), low: p.low ?? p.range?.[0], high: p.high ?? p.range?.[1], ...c };
  }).filter(p => p.gov.n);
  return { generatedAt: new Date().toISOString(), period, stats, checks: { withheld }, categories: CATS, products };
}

/** Everything in the database that the catalogue or the automatic products can use. */
export async function buildSite(db) {
  const catalog = read('catalog.json'), auto = read('data/auto.json', {}), older = read('data/diavgeia.json', {});
  db.exec('CREATE INDEX IF NOT EXISTS decision_adam ON decision(adam); CREATE INDEX IF NOT EXISTS decision_date ON decision(date)');
  const codes = new Set(catalog.products.flatMap(p => p.cpv)), keep = new Set((auto.products || []).flatMap(p => p.buys.map(b => `${b.adam} ${b.n}`))), rows = [];
  for (const r of db.prepare('SELECT l.*, c.date, c.org, c.supplier, c.ada, c.award FROM line l JOIN contract c ON c.adam=l.adam WHERE c.live=1 AND l.descr IS NOT NULL').iterate())
    if (keep.has(`${r.adam} ${r.n}`) || String(r.cpv).split(' ').some(c => codes.has(c))) rows.push({ ...r, desc: r.descr, lump: !!r.lump });
  const byAda = db.prepare('SELECT type t FROM decision WHERE ada=?'), byAward = db.prepare('SELECT ada id, type t FROM decision WHERE adam=? LIMIT 1');
  const decide = r => {
    const award = r.award && byAward.get(r.award), cited = (r.ada || '').split(' ').filter(a => a && !['NOT_FOUND', 'REVOKED'].includes(older[a]?.status)).map(id => ({ id, t: byAda.get(id)?.t ?? older[id]?.type ?? null }));
    return [...(award ? [{ ...award }] : []), ...cited.filter(x => x.id !== award?.id)].slice(0, 3);
  };
  const one = q => db.prepare(q).get(), c = one('SELECT count(*) n, min(date) a, max(date) b FROM contract'), days = one("SELECT min(key) a FROM done WHERE source='kimdis'"), dec = one('SELECT count(*) n, min(date) a, max(date) b FROM decision');
  const d = build({ rows, catalog, auto, retail: read('data/retail.json', []), verified: read('data/verified.json', []), signed: read('data/signed.json', []), decide, period: { from: days.a || c.a, to: c.b },
    stats: { contracts: c.n, lines: one('SELECT count(*) n FROM line').n, decisions: dec.n, decisionsFrom: dec.a, decisionsTo: dec.b, unusable: one('SELECT count(*) n FROM contract WHERE live=1 AND adam NOT IN (SELECT adam FROM line)').n } });
  fs.writeFileSync('site/data.json.tmp', JSON.stringify(d)); fs.renameSync('site/data.json.tmp', 'site/data.json'); return d;
}
if (import.meta.main ?? process.argv[1]?.endsWith('build.mjs')) {
  const { open } = await import('./db.mjs'); const d = await buildSite(open());
  console.log(d.stats, d.checks); for (const p of d.products) console.log(p.id.padEnd(22), 'n', p.gov.n, 'mid', p.gov.mid, `[${p.gov.lo}–${p.gov.hi}]`, 'shop', p.ref ?? '—', 'linked', p.buys.filter(b => b.ada.length).length);
}
