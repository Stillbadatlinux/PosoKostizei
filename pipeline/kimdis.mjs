// ΚΗΜΔΗΣ open data → data/raw/contracts.jsonl. Public, no key. The register limits callers to 350 requests/minute.
//   node pipeline/kimdis.mjs --days=180 --maxpages=40
import fs from 'node:fs';
import { request } from './http.mjs';
const BASE = 'https://cerpp.eprocurement.gov.gr/khmdhs-opendata';
const arg = Object.fromEntries(process.argv.slice(2).map(s => s.replace(/^--/, '').split('=')));
const iso = d => d.toISOString().slice(0, 10);

export async function search(body, maxPages = 40) {
  const out = [];
  for (let page = 0; page < maxPages; page++) {
    const r = await request(`${BASE}/contract?page=${page}`, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });
    if (r.status === 404) break; // the register's way of saying "no results"
    if (r.status !== 200) throw new Error(`KIMDIS HTTP ${r.status}: ${r.text.slice(0, 200)}`);
    const j = JSON.parse(r.text); out.push(...(j.content || []));
    if (j.last || !(j.content || []).length) break;
    if (page === maxPages - 1) console.warn('  stopped at the page limit; results are partial', JSON.stringify(body));
  }
  return out;
}

if (import.meta.main ?? process.argv[1]?.endsWith('kimdis.mjs')) {
  const cat = JSON.parse(fs.readFileSync('catalog.json', 'utf8'));
  const cpvs = arg.cpv ? arg.cpv.split(',') : [...new Set(cat.products.flatMap(p => p.cpv))];
  const to = new Date(arg.to || Date.now()); const from = arg.from ? new Date(arg.from) : new Date(+to - (+arg.days || 360) * 864e5);
  fs.mkdirSync('data/raw', { recursive: true });
  const file = 'data/raw/contracts.jsonl'; const seen = new Map();
  if (fs.existsSync(file)) for (const l of fs.readFileSync(file, 'utf8').split('\n')) if (l) { const c = JSON.parse(l); seen.set(c.referenceNumber, c); }
  const failed = [];
  const jobs = [];
  // The server silently clamps a query to six months, so walk back in 150-day windows.
  for (const cpv of cpvs) for (let end = +to; end > +from; end -= 150 * 864e5) jobs.push({ cpv, dateFrom: iso(new Date(Math.max(+from, end - 150 * 864e5))), dateTo: iso(new Date(end)) });
  const save = () => fs.writeFileSync(file, [...seen.values()].map(c => JSON.stringify(c)).join('\n') + '\n');
  const worker = async () => {
    for (let j; (j = jobs.shift());) {
      try { const r = await search({ cpvItems: [j.cpv], dateFrom: j.dateFrom, dateTo: j.dateTo }, +arg.maxpages || 40); for (const c of r) seen.set(c.referenceNumber, c); console.log(`${j.cpv} ${j.dateFrom}: ${r.length}`); save(); }
      catch (e) { failed.push(`${j.cpv} ${j.dateFrom}`); console.error(`  ${j.cpv} ${j.dateFrom}: ${e.message}`); }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  fs.writeFileSync('data/raw/pull.json', JSON.stringify({ from: iso(from), to: iso(to), at: new Date().toISOString(), failed }));
  console.log(`${seen.size} contracts saved` + (failed.length ? `; ${failed.length} queries FAILED` : ''));
  if (failed.length) process.exitCode = 1;
}
