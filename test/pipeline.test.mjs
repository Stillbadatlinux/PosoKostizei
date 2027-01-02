import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { personal } from '../pipeline/shards.mjs';
import { unitLines, quantile, isCompany } from '../pipeline/prices.mjs';
import { latin, models } from '../pipeline/text.mjs';
import { parseRobots } from '../pipeline/http.mjs';
import { fromJsonLd, parseManual } from '../pipeline/retail.mjs';
import { build, match, nearest } from '../pipeline/build.mjs';
const catalog = JSON.parse(fs.readFileSync(new URL('../catalog.json', import.meta.url)));
const P = id => catalog.products.find(p => p.id === id);
const line = (quantity, costWithoutVAT, shortDescription = 'x') => ({ quantity, costWithoutVAT, shortDescription });
const c = (totalCostWithoutVAT, ...objectDetailsList) => ({ totalCostWithoutVAT, objectDetailsList });

test('cost field read as line total when the lines sum to the contract', () => { const r = unitLines(c(1000, line(10, 600), line(4, 400))); assert.equal(r.how, 'line-total'); assert.deepEqual(r.lines.map(l => l.net), [60, 100]); });
test('cost field read as unit price when quantity × cost sums to the contract', () => { const r = unitLines(c(1000, line(10, 60), line(4, 100))); assert.equal(r.how, 'unit-price'); assert.deepEqual(r.lines.map(l => l.net), [60, 100]); });
test('contracts that do not add up are rejected', () => { assert.equal(unitLines(c(999, line(10, 60), line(4, 30))).how, 'mismatch'); assert.equal(unitLines(c(10, line(null, 10))).how, 'incomplete'); });
test('a lump sum with quantity 1 and a plural description is not a unit price', () => { const [l] = unitLines(c(900, line(1, 900, 'Προμήθεια οθόνες 24" ιντσών'))).lines; assert.equal(match(P('monitor-24'), l), null); });
test('Greek look-alike letters match Latin patterns', () => { assert.equal(latin('ΗΡ Α4'), 'HP A4'); assert.ok(match(P('paper-a4'), { desc: 'Χαρτί Α4 80gr', net: 3.5, qty: 100 })); });
test('a five-ream box becomes five reams', () => { const m = match(P('paper-a4'), { desc: 'Χαρτί Α4 (κουτί 5 δεσμίδων)', net: 17.5, qty: 10 }); assert.equal(m.net, 3.5); assert.equal(m.qty, 50); });
test('A3 paper and A/C servicing are excluded', () => { assert.equal(match(P('paper-a4'), { desc: 'ΧΑΡΤΙ Α4 ΚΑΙ Α3', net: 4, qty: 9 }), null); assert.equal(match(P('ac-12000'), { desc: 'Συντήρηση κλιματιστικών 12000 BTU', net: 300, qty: 9 }), null); });
test('model extraction skips specifications', () => assert.deepEqual(models('Εκτυπωτής ΗΡ LaserJet M404dn 1200dpi 256MB'), [{ brand: 'HP', model: 'M404DN' }]));
test('sole traders are not named, companies are', () => { assert.ok(isCompany('ΠΑΡΑΔΕΙΓΜΑ Α.Ε.')); assert.ok(isCompany('ΔΟΚΙΜΗ ΙΚΕ')); assert.ok(!isCompany('ΠΑΠΑΔΟΠΟΥΛΟΣ ΓΕΩΡΓΙΟΣ')); });
test('food is grossed up at 13%, services are not goods, generic goods use the middle shop price', () => {
  const k = build({ catalog, contracts: [{ ...c(120, line(100, 120, 'ΓΑΛΑ ΦΡΕΣΚΟ 1 ΛΙΤΡΟ')), referenceNumber: 'X' }], retail: [1, 2, 9].map(price => ({ product: 'milk-fresh', store: 'S', price, url: 'https://e.gr', at: '2026-12-01' })) }).products[0];
  assert.equal(k.gov.mid, 1.36); assert.equal(k.ref, 2); assert.equal(match(P('ac-12000'), { desc: 'Εγκατάσταση κλιματιστικού 12000 BTU', unit: 'Υπηρεσία', net: 300, qty: 9 }), null); });
test('single-model prices need a check against the signed contract, which overrides the register', () => {
  const contracts = [{ ...c(4600, line(10, 4600, 'Εκτυπωτές Lexmark MS431dw')), referenceNumber: 'A' }];
  const none = build({ catalog, contracts }); assert.equal(none.products.length, 0); assert.equal(none.checks.withheld, 1);
  const p = build({ catalog, contracts, verified: [{ product: 'lexmark-ms431dw', adam: 'A', net: 215 }] }).products[0]; assert.equal(p.gov.mid, 266.6); assert.ok(p.buys[0].ok); });
test('generic outliers are held back until verified; packs can be corrected', () => {
  const mk = (id, cost) => ({ ...c(cost * 10, line(10, cost * 10, 'ΧΑΡΤΙ Α4')), referenceNumber: id }); const contracts = [mk('a', 2.5), mk('b', 2.6), mk('c', 2.4), mk('d', 9.95)];
  assert.equal(build({ catalog, contracts }).products[0].gov.n, 3);
  const q = build({ catalog, contracts, verified: [{ product: 'paper-a4', adam: 'd', net: 1.99, pack: 5 }] }).products[0]; assert.equal(q.gov.n, 4); assert.equal(q.gov.qty, 80); });
test('quantile', () => { assert.equal(quantile([3, 1, 2], .5), 2); assert.equal(quantile([], .5), null); });
test('robots rules: longest match wins', () => { const ok = parseRobots('User-agent: *\nDisallow: /search\nAllow: /search/about\nDisallow: /*?q='); assert.ok(ok('/p/1')); assert.ok(!ok('/search?x')); assert.ok(ok('/search/about')); assert.ok(!ok('/a?q=1')); });
test('retail JSON-LD, Greek price format and manual csv', () => {
  assert.deepEqual(fromJsonLd('<script type="application/ld+json">{"@graph":[{"@type":"Product","name":"X","offers":{"@type":"Offer","price":"1.299,90","priceCurrency":"EUR"}}]}</script>'), { title: 'X', price: 1299.9, inStock: true });
  assert.equal(parseManual('h\npaper-a4;Shop;T;3,90;https://e.gr/1;2026-12-01\npaper-a4;Shop;T;3,90;javascript:1;2026-12-01').length, 1);
});
test('build joins purchases with shop prices and keeps the sources', () => {
  const d = build({ catalog, contracts: [{ ...c(350, line(100, 350, 'ΧΑΡΤΙ Α4 80ΓΡ')), referenceNumber: '26SYMV000000001', contractRelatedADA: { number3: '9ΒΗ6Ω96-6Ψ8, 95ΟΣΩ96-ΦΚΦ' }, organization: { value: 'ΔΗΜΟΣ ΔΟΚΙΜΗΣ' }, contractSignedDate: '2026-11-02' }], retail: [{ product: 'paper-a4', store: 'S', title: 'T', price: 4, url: 'https://e.gr', at: '2026-12-01' }] });
  assert.equal(d.products.length, 1); assert.equal(d.products[0].gov.mid, 4.34); assert.equal(d.products[0].buys[0].ada.length, 2); assert.equal(d.products[0].retail[0].price, 4);
});

test('lines that name a person stay out of the public search', () => {
  for (const s of ['Φάρμακα για ασθενή', 'Σύμβαση με τον κ. Αθανάσιο Μπίζο', 'ΠΕΤΡΕΛΑΙΟ ΚΕΣΚΙΝΟΓΛΟΥ ΙΩΑΝΝΗΣ', 'ΕΙΔΗ ΚΑΘΑΡΙΟΤΗΤΑΣ ΣΚΑΜΑΓΚΑΣ ΜΙΧΑΗΛ', 'τηλ. 6912345678', 'a@b.gr']) assert.equal(personal(s), true, s);
  for (const s of ['Πέτρα Πηλίου', 'Άδεια για ένα χρήστη', 'Αποστολή αντισηπτικού', 'ΔΗΜΟΣ ΑΓΙΟΥ ΝΙΚΟΛΑΟΥ', 'Προμήθεια για τον ΚΑ 70-6643', 'Χαρτί Α4 80 γρ.']) assert.equal(personal(s), false, s);
});

test('PosoKanei cost: totals add up and every line has a source', async () => {
  const { COST, sum } = await import('../site/cost.js');
  assert.equal(sum(x => x.ad), 4571476); assert.equal(sum(() => true), 5041808); assert.equal(Math.round(370000 * 1.24), COST.find(x => x.max).eur);
  for (const x of COST) assert.ok((x.ada || /^https:/.test(x.url)) && x.el.length === 2 && x.en.length === 2);
});
test('fuel counts only from its start date, and wrong goods stay out', () => {
  const l = { desc: 'ΠΕΤΡΕΛΑΙΟ ΘΕΡΜΑΝΣΗΣ', unit: 'Λίτρο', net: 1.2, qty: 1000 };
  assert.ok(match(P('heating-oil'), { ...l, date: '2026-11-02' })); assert.equal(match(P('heating-oil'), { ...l, date: '2025-11-02' }), null); assert.equal(match(P('heating-oil'), l), null);
  const x = (id, desc, net, unit = 'Τεμάχιο') => match(P(id), { desc, net, qty: 1, unit });
  assert.ok(x('mouse', 'Ποντίκι Η/Υ', 10)); assert.equal(x('mouse', 'ΜΟΣΧΑΡΙ ΠΟΝΤΙΚΙ', 14), null); assert.ok(x('ac-9000', 'Κλιματιστικό 9.000 btu', 400)); assert.equal(x('ac-9000', 'Κλιματιστικό 9.000 btu με εγκατάσταση', 400), null);
});
test('fuel is set against the pump price nearest each contract', () => {
  const shops = [{ at: '2026-10-15', price: 1.5 }, { at: '2026-12-15', price: 1.2 }, { at: '2026-12-20', price: 1.1 }], at = (...d) => d.map(d => ({ d }));
  assert.equal(nearest(at('2026-10-02', '2026-10-20', '2026-12-16'), shops), 1.5); assert.equal(nearest(at('2026-12-14'), shops), 1.2);
});
test('every product has a picture of its own, CPV codes and at least one shop price', async () => {
  const { sub, picture } = await import('../site/shelf.js'), retail = parseManual(fs.readFileSync(new URL('../data/retail-manual.csv', import.meta.url), 'utf8'));
  assert.equal(new Set(catalog.products.map(p => p.id)).size, catalog.products.length);
  const plain = [picture({ id: '-', cat: 'food' }), picture({ id: '-', cat: 'x' })];
  for (const p of catalog.products) { assert.ok(p.cpv.length, p.id); assert.ok(p.cat === 'fuel' || sub(p), p.id); assert.ok(!plain.includes(picture(p)), p.id); assert.ok(retail.some(r => r.product === p.id), p.id); }
});
test('vehicles and leases come only from contracts that were opened and read', () => {
  const signed = JSON.parse(fs.readFileSync(new URL('../data/signed.json', import.meta.url), 'utf8')), own = catalog.products.filter(p => p.signed);
  assert.deepEqual([...new Set(signed.map(s => s.product))].sort(), own.map(p => p.id).sort());
  for (const s of signed) { const p = own.find(p => p.id === s.product), gross = s.net * 1.24; assert.match(s.adam, /^\d\dSYMV\d+$/); assert.ok(s.qty > 0 && s.note.el && s.note.en); assert.ok(gross >= p.range[0] && gross <= p.range[1], s.adam); }
  const p = { id: 'car', cat: 'vehicles', kind: 'exact', signed: true, name: { el: 'Α', en: 'A' }, unit: { el: 'όχημα', en: 'vehicle' }, vat: 24 }, s = { product: 'car', adam: '26SYMV1', date: '2026-05-01', org: 'Δήμος', supplier: null, ada: 'ΑΒΓ', desc: 'Αυτοκίνητο', qty: 2, net: 10000, note: { el: 'α', en: 'a' } };
  const row = { adam: '26SYMV9', n: 0, date: '2026-05-01', org: 'Δήμος', desc: 'Αυτοκίνητο', unit: 'Τεμάχιο', qty: 1, net: 9000 }, [x] = build({ rows: [row], catalog: { products: [p] }, signed: [s], retail: [{ product: 'car', store: 'Α', price: 12000, at: '2026-05-01' }] }).products;
  assert.equal(x.gov.n, 1); assert.equal(x.gov.mid, 12400); assert.equal(x.ref, 12000); assert.deepEqual(x.buys[0].ada, [{ id: 'ΑΒΓ', t: null }]);
});
