// Consumer prices → data/retail.json. Two routes:
//  1. product pages listed in catalog.json (`shops`), read through their schema.org JSON-LD, only where robots.txt allows it;
//  2. data/retail-manual.csv (product;store;title;price;url;date;source): prices a person or a licensed feed supplies.
import fs from 'node:fs';
import { request, allowed } from './http.mjs';
const flat = x => (Array.isArray(x) ? x.flatMap(flat) : x && typeof x === 'object' ? [x, ...flat(x['@graph'] ?? [])] : []);
const price = v => { if (typeof v === 'number') return v; const s = String(v ?? '').replace(/[^\d.,]/g, ''); return +(/,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')) || null; };

export function fromJsonLd(html) {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let j; try { j = JSON.parse(m[1]); } catch { continue; }
    for (const n of flat(j)) if ([].concat(n['@type']).includes('Product')) for (const o of flat(n.offers)) {
      const p = price(o.lowPrice ?? o.price ?? flat(o.priceSpecification)[0]?.price);
      if (p && (o.priceCurrency ?? 'EUR') === 'EUR') return { title: String(n.name || ''), price: p, inStock: !/OutOfStock|Discontinued/.test(o.availability || '') };
    }
  }
  return null;
}
export function parseManual(csv) {
  return csv.split(/\r?\n/).slice(1).filter(l => l.trim()).map(l => { const [product, store, title, p, url, at, src] = l.split(';').map(s => s.trim()); return { product, store, title, price: price(p), url, at, src: src || 'shop' }; })
    .filter(r => r.product && r.price > 0 && /^https:\/\//.test(r.url) && /^\d{4}-\d\d-\d\d$/.test(r.at));
}
if (import.meta.main ?? process.argv[1]?.endsWith('retail.mjs')) {
  const cat = JSON.parse(fs.readFileSync('catalog.json', 'utf8')); const out = []; const today = new Date().toISOString().slice(0, 10); const skipped = {};
  for (const p of cat.products) for (const s of p.shops || []) {
    const why = w => ((skipped[`${s.store}: ${w}`] ??= []).push(p.id));
    try {
      if (!(await allowed(s.url))) { why('robots.txt does not allow it'); continue; }
      const r = await request(s.url, { gap: 4000, headers: { 'Accept-Language': 'el' } });
      if (r.status !== 200) { why(`HTTP ${r.status}`); continue; }
      const o = fromJsonLd(r.text); if (!o) { why('no structured price'); continue; } if (!o.inStock) { why('out of stock'); continue; }
      out.push({ product: p.id, store: s.store, title: o.title, price: o.price, url: s.url, at: today, src: 'shop' });
    } catch (e) { why(e.message.slice(0, 80)); }
  }
  if (fs.existsSync('data/retail-manual.csv')) out.push(...parseManual(fs.readFileSync('data/retail-manual.csv', 'utf8')));
  fs.writeFileSync('data/retail.json', JSON.stringify(out, null, 1));
  console.log(`${out.length} consumer prices`); for (const [k, v] of Object.entries(skipped)) console.log(`  skipped ${v.length} × ${k}`);
}
