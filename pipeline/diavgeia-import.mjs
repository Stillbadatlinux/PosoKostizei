// Every purchase award on Diavgeia → SQLite. Restart it any time: finished weeks are skipped.
//   node pipeline/diavgeia-import.mjs --years=2 --types=Δ.1,Δ.2.2
// Δ.1 = direct award, Δ.2.2 = tender award. Payments, staffing and other acts carry no item information and are not imported.
import { request } from './http.mjs';
import { open, tx, windows, iso } from './db.mjs';
import { isCompany } from './prices.mjs';
const API = 'https://diavgeia.gov.gr/luminapi/opendata', SIZE = 500;
const arg = Object.fromEntries(process.argv.slice(2).map(s => s.replace(/^--/, '').split('=')));

export function row(d) {
  const x = d.extraFieldValues || {}, who = [x.person].flat().filter(Boolean)[0]?.name?.trim() || '';
  const amount = [x.awardAmount].flat()[0]?.amount;
  return [d.ada, d.decisionTypeId, d.issueDate ? iso(new Date(d.issueDate + 3 * 36e5)) : null, d.organizationId ?? null, String(d.subject || '').slice(0, 400),
    Number.isFinite(amount) ? amount : null, [x.cpv].flat().filter(Boolean).join(' ') || null, isCompany(who) ? who.slice(0, 160) : null, x.adam || null];
}
if (import.meta.main ?? process.argv[1]?.endsWith('diavgeia-import.mjs')) {
  const db = open(), to = arg.to || iso(new Date()), from = arg.from || iso(new Date(Date.now() - (+arg.years || 2) * 365.25 * 864e5));
  if (!db.prepare('SELECT count(*) n FROM org').get().n) {
    const r = await request(`${API}/organizations.json?status=all`); if (r.status === 200) { const add = db.prepare('INSERT OR REPLACE INTO org VALUES(?,?)'); tx(db, () => JSON.parse(r.text).organizations.forEach(o => add.run(o.uid, o.label))); }
  }
  const put = db.prepare('INSERT OR REPLACE INTO decision VALUES(?,?,?,?,?,?,?,?,?)'), mark = db.prepare('INSERT OR REPLACE INTO done VALUES(?,?,?,?)'), has = db.prepare('SELECT 1 FROM done WHERE source=? AND key=?');
  const jobs = []; const failed = []; let total = 0;
  // Windows are anchored to Mondays so that a later run asks for the same weeks and can skip them.
  const monday = new Date(from + 'T00:00:00Z'); monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  for (const w of windows(iso(monday), to, 7).reverse()) for (const type of (arg.types || 'Δ.1,Δ.2.2').split(',')) if (!has.get('diavgeia', `${type} ${w[0]}`)) jobs.push([type, ...w]);
  console.log(`${jobs.length} week queries to go`);
  const worker = async () => { for (let j; (j = jobs.shift());) {
    const [type, a, b] = j;
    try {
      let got = 0, all = Infinity;
      for (let page = 0; page * SIZE < all; page++) {
        // The API reads to_issue_date as midnight at the start of that day, hence the extra day.
        const q = new URLSearchParams({ type, from_issue_date: a, to_issue_date: iso(new Date(+new Date(b) + 864e5)), size: SIZE, page });
        const r = await request(`${API}/search.json?${q}`, { headers: { Accept: 'application/json' }, gap: 350 });
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        const d = JSON.parse(r.text); all = d.info.total; got += d.decisions.length; tx(db, () => d.decisions.forEach(x => put.run(...row(x))));
        if (!d.decisions.length) break;
      }
      if (got < all) throw new Error(`got ${got} of ${all}`);
      total += got; if (Date.now() - new Date(b) > 14 * 864e5) mark.run('diavgeia', `${type} ${a}`, got, new Date().toISOString()); // recent weeks still receive late postings
      console.log(`${type} ${a} ${got} (total ${total}, ${jobs.length} left)`);
    } catch (e) { failed.push(j.join(' ')); console.error(`FAILED ${j.join(' ')}: ${e.message}`); }
  } };
  await Promise.all([worker(), worker(), worker()]);
  console.log(`DONE ${total} decisions, ${failed.length} failed queries`); if (failed.length) process.exitCode = 1;
}
