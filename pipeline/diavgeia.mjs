// Confirms each linked ADA against Diavgeia's own API → data/diavgeia.json (subject, status, PDF, date).
import fs from 'node:fs';
import { request } from './http.mjs';
const site = JSON.parse(fs.readFileSync('site/data.json', 'utf8'));
const file = 'data/diavgeia.json'; const known = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const adas = [...new Set(site.products.flatMap(p => p.buys.flatMap(b => b.ada.map(a => a.id))))].filter(a => !known[a]);
let bad = 0;
for (const ada of adas) {
  const r = await request(`https://diavgeia.gov.gr/luminapi/opendata/decisions/${encodeURIComponent(ada)}.json`, { headers: { Accept: 'application/json' }, gap: 300 });
  if (r.status === 404) { known[ada] = { status: 'NOT_FOUND' }; continue; }
  if (r.status !== 200) { bad++; if (bad > 5) { console.error('Diavgeia keeps refusing; stopping'); break; } continue; }
  const d = JSON.parse(r.text); known[ada] = { status: d.status, subject: d.subject, pdf: d.documentUrl, type: d.decisionTypeId, date: d.issueDate };
}
fs.writeFileSync(file, JSON.stringify(known, null, 1));
console.log(`${Object.keys(known).length} decisions known, ${bad} failed`);
