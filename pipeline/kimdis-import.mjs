// Supply contracts on ΚΗΜΔΗΣ → SQLite, one line per item. Restart it any time: finished weeks are skipped.
//   node pipeline/kimdis-import.mjs --years=2          goods a household also buys (data/cpv-consumer.json)
//   node pipeline/kimdis-import.mjs --years=2 --all    every supply contract, about three times as many
import fs from 'node:fs';
import { request } from './http.mjs';
import { open, tx, windows, iso } from './db.mjs';
import { unitLines, isCompany, adas } from './prices.mjs';
const API = 'https://cerpp.eprocurement.gov.gr/khmdhs-opendata/contract';
const arg = Object.fromEntries(process.argv.slice(2).map(s => s.replace(/^--/, '').split('=')));

/** The award act (26AWRD…) behind a contract. Diavgeia records the same number, which ties the two registers together. */
const awardOf = c => [c.auctionRefNo, ...(c.objectDetailsList || []).map(o => o.requestRefNo)].join(' ').match(/\d\dAWRD\d+/)?.[0] ?? null;
/** A register entry → { contract, lines }, or null for works and services. Contracts that do not add up keep no lines. */
export function flatten(c) {
  if (c.contractType?.value && !/Προμήθει/i.test(c.contractType.value)) return null;
  const sup = c.contractingDataDetails?.contractingMembersDataList?.[0]?.name?.trim() || '', live = !c.cancelled && !c.nextRefNo?.length;
  return {
    contract: [c.referenceNumber, String(c.contractSignedDate || c.submissionDate || '').slice(0, 10), String(c.organization?.value || '').trim(), isCompany(sup) ? sup.slice(0, 160) : null, String(c.title || '').slice(0, 300), c.totalCostWithoutVAT ?? null, adas(c).slice(0, 3).join(' ') || null, awardOf(c), +live],
    lines: live ? unitLines(c).lines.map(l => [c.referenceNumber, l.i, l.cpv.join(' '), l.desc.slice(0, 300), l.unit, l.qty, l.net, +l.lump]) : [],
  };
}
export function store(db) {
  const pc = db.prepare('INSERT OR REPLACE INTO contract VALUES(?,?,?,?,?,?,?,?,?)'), pl = db.prepare('INSERT OR REPLACE INTO line VALUES(?,?,?,?,?,?,?,?)'), del = db.prepare('DELETE FROM line WHERE adam=?');
  return list => { let n = 0; tx(db, () => { for (const c of list) { const f = flatten(c); if (!f) continue; n++; pc.run(...f.contract); del.run(c.referenceNumber); f.lines.forEach(l => pl.run(...l)); } }); return n; };
}
if (import.meta.main ?? process.argv[1]?.endsWith('kimdis-import.mjs')) {
  const db = open(), put = store(db), to = arg.to || iso(new Date()), start = new Date(arg.from || Date.now() - (+arg.years || 2) * 365.25 * 864e5);
  const from = iso(new Date(start - ((start.getUTCDay() + 6) % 7) * 864e5)); // weeks start on Monday, so a later run finds the same ones done
  const mark = db.prepare('INSERT OR REPLACE INTO done VALUES(?,?,?,?)'), has = db.prepare('SELECT 1 FROM done WHERE source=? AND key=?');
  const source = arg.all === undefined ? 'kimdis' : 'kimdis-all', body = { contractType: '13', ...(source === 'kimdis' && { cpvItems: JSON.parse(fs.readFileSync('data/cpv-consumer.json', 'utf8')) }) }; // contractType 13 = supplies
  const jobs = windows(from, to, 7).reverse().filter(w => !has.get(source, w[0])), failed = []; let kept = 0, seen = 0;
  console.log(`${jobs.length} weeks to go`);
  const worker = async () => { for (let w; (w = jobs.shift());) {
    const [d, end] = w;
    try {
      let got = 0, all = 0;
      for (let page = 0; ; page++) {
        // The register documents 350 requests a minute, but in practice refuses for ~15 s at a time well below that.
        const r = await request(`${API}?page=${page}`, { method: 'POST', gap: 1200, cool: 8, flat: true, tries: 40, body: JSON.stringify({ ...body, dateFrom: d, dateTo: end }), headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });
        if (r.status === 404) break; if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        const j = JSON.parse(r.text); all = j.totalElements; got += j.content.length; kept += put(j.content); if (j.last || !j.content.length) break;
      }
      if (got < all) throw new Error(`got ${got} of ${all}`);
      seen += got; if (Date.now() - new Date(end) > 7 * 864e5) mark.run(source, d, got, new Date().toISOString());
      console.log(`${d} ${got} (kept ${kept} of ${seen}, ${jobs.length} weeks left)`);
    } catch (e) { failed.push(d); console.error(`FAILED ${d}: ${e.message}`); }
  } };
  await Promise.all([worker(), worker()]);
  console.log(`DONE ${seen} contracts read, ${kept} supplies kept, ${failed.length} failed weeks`); if (failed.length) process.exitCode = 1;
}
