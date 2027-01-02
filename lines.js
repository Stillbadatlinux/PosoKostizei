// Finds contract lines: through the local server when there is one, otherwise in the static files under lines/.
import { latin } from './tasks.js';
const cache = new Map(), get = f => cache.get(f) || cache.set(f, fetch(`lines/${f}`).then(r => { if (!r.ok) throw new Error(f); return r.json(); }).catch(e => { cache.delete(f); throw e; })).get(f);
export const meta = () => get('meta.json');
const stems = s => (latin(s).match(/[\p{L}\p{N}]{2,}/gu) || []).map(w => w.slice(0, 14));
/** Line numbers holding a word that starts with `stem`. */
async function has(stem, m) {
  const c = stem.codePointAt(0).toString(16); if (!m.first.includes(c)) return new Set();
  const out = new Set(), idx = await get(`i-${c}.json`); for (const w in idx) if (w.startsWith(stem)) { let n = 0; for (const d of idx[w]) out.add(n += d); } return out;
}
const both = (a, b) => new Set([...a].filter(x => b.has(x)));
/** `groups` is a list of alternatives lists; a line needs one from each. Newest first. */
export async function find(groups, limit) {
  const m = await meta(); let hit = null;
  for (const g of groups) {
    const any = new Set();
    for (const alt of g) { let s = null; for (const w of stems(alt)) { const x = await has(w, m); s = s ? both(s, x) : x; } if (s) s.forEach(x => any.add(x)); }
    if (!g.some(a => stems(a).length)) continue; hit = hit ? both(hit, any) : any;
  }
  const ids = [...(hit || [])].sort((a, b) => a - b), top = ids.slice(0, limit), parts = new Map();
  await Promise.all([...new Set(top.map(i => Math.floor(i / m.size)))].map(async p => parts.set(p, await get(`${p}.json`))));
  return { total: ids.length, lines: top.map(i => { const p = parts.get(Math.floor(i / m.size)), [d, o, desc, unit, q, net, adam, n, ada, lump] = p.lines[i % m.size]; return { d, org: p.orgs[o], desc, unit, q, net, adam, n, ada, lump }; }) };
}
