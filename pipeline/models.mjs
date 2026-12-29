// Lists the exact models the State buys most often, to extend catalog.json.
import fs from 'node:fs';
import { unitLines, quantile, round } from './prices.mjs';
import { models } from './text.mjs';
const m = new Map();
for (const l of fs.readFileSync('data/raw/contracts.jsonl', 'utf8').split('\n')) { if (!l) continue; const c = JSON.parse(l); if (c.cancelled) continue;
  for (const x of unitLines(c).lines) for (const k of models(x.desc)) { const id = `${k.brand} ${k.model}`; (m.get(id) ?? m.set(id, []).get(id)).push({ net: x.net, d: x.desc }); } }
[...m].sort((a, b) => b[1].length - a[1].length).slice(0, +process.argv[2] || 60).forEach(([k, v]) => console.log(v.length, k, round(quantile(v.map(x => x.net * 1.24), .5)), '|', v[0].d.slice(0, 90)));
