import { CATS, compare } from './tasks.js';
import { T } from './text.js';
import * as L from './lines.js';
import { connect } from './hosted.js';
import { PHOTOS } from './photos.js';
import { mascot } from './mascot.js';
import { COST, CHECKED, sum } from './cost.js';
import { SUBS, picture, catPicture, photo, sub, size } from './shelf.js';
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const S = { lang: store.get('lang', 'el'), q: '', sort: 'n', lists: null, cur: 0, f: { sub: '', shop: '', side: '' }, all: false, per: true, hist: false, lq: '', lines: null, job: null, out: null };
let D = null, api = null, hosted = null, ready = false;
const $ = s => document.querySelector(s), app = $('#app'), t = () => T[S.lang], e = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), url = u => /^https:\/\//.test(u) ? e(u) : '#home';
const loc = () => S.lang === 'el' ? 'el-GR' : 'en-GB', eur = n => new Intl.NumberFormat(loc(), { style: 'currency', currency: 'EUR' }).format(n), num = n => new Intl.NumberFormat(loc(), { maximumFractionDigits: 1 }).format(n);
const day = (s, o = { day: 'numeric', month: 'short', year: 'numeric' }) => /^\d{4}-\d\d-\d\d$/.test(s) ? new Date(s + 'T12:00').toLocaleDateString(loc(), o) : '';
const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ'), name = p => e(p.name[S.lang] || p.name.el);
const I = { bars: 'M6 20v-7M12 20V4M18 20v-10', medal: 'M12 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM9 12l-1.500 9 4.500-2.500 4.500 2.500L15 12', addlist: 'M4 6h13M4 11h13M4 16h7M18 14v7M14.500 17.500h7', note: 'M5 4h14v16H5zM9 9h7M9 12h7M9 15h7', next: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', all: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', list: 'M4 5h2l2 11h10l2-8H7M9 20h.01M17 20h.01', lines: 'M6 2h8l5 5v15H6zM14 2v5h5M9 12h7M9 16h7', claude: 'M12 3v18M3 12h18M6 6l12 12M18 6L6 18', method: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01', state: 'M3 10l9-6 9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 21h18' };
const glass = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500 21 21"/></svg>', icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
const diff = p => p.ref ? p.gov.mid / p.ref - 1 : null;
const badge = p => { const d = diff(p); if (d == null) return ''; const n = Math.round(Math.abs(d) * 100); return `<span class="badge ${n ? d > 0 ? 'up' : 'down' : ''}">${!n ? t().same : d > 0 ? t().more(n) : t().less(n)}</span>`; };
const say = p => { const d = p.gov.mid - p.ref; return Math.abs(d) < .01 ? t().eq : d > 0 ? t().up(eur(d)) : t().down(eur(-d)); };
// ---- shopping lists: up to five, fifty products each ----
{ const l = store.get('lists', null), old = store.get('basket', {}); S.lists = Array.isArray(l) && l.length && l.every(x => x && typeof x.items === 'object') ? l.slice(0, 5) : [{ name: '', items: old && typeof old === 'object' ? old : {} }]; }
const cur = () => S.lists[S.cur] || S.lists[S.cur = 0], inB = p => cur().items[p.id] > 0, lname = (l, i) => l.name || t().listN(i + 1);
/** The cheapest offer of each shop, cheapest shop first. */
const offers = p => { const m = new Map(); for (const r of p.retail) if (!(m.get(r.store)?.price <= r.price)) m.set(r.store, r); return [...m.values()].sort((a, b) => a.price - b.price); };
const hue = s => ({ 'ΑΒ': 205, 'Σκλαβενίτης': 18, 'My Market': 335, Skroutz: 38, BestPrice: 265, 'Πλαίσιο': 0, Public: 185 }[s] ?? [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7)), chip = s => `<span class="chip" style="--h:${hue(s)}" aria-hidden="true">${e(s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase())}</span>`, stateChip = `<span class="chip gov" aria-hidden="true">${icon('state')}</span>`;
const unitPrice = (p, n) => { const z = size(p); return z ? `${eur(n / z[0])} / ${t().perU[z[1]]}` : ''; };
const dmy = s => day(s, { day: '2-digit', month: '2-digit', year: '2-digit' }), seen = p => p.retail.reduce((m, r) => (r.at > m ? r.at : m), '') || p.buys[0]?.d || '';
const best = `<span class="best">${icon('medal')}</span>`, addBtn = p => `<button class="btn add ${inB(p) ? 'on' : ''}" data-add="${e(p.id)}" aria-pressed="${inB(p)}" aria-label="${inB(p) ? t().remA(name(p)) : t().addA(name(p))}">${icon('addlist')}<span>${inB(p) ? t().added : t().addL}</span></button>`;
/** The State's price against the shops', short enough for a narrow card. */
const gap = p => { const d = diff(p); if (d == null) return ''; const n = Math.round(d * 100); return `<span class="badge ${n > 0 ? 'up' : n < 0 ? 'down' : ''}">${n ? `${t().state} ${n > 0 ? '+' : '−'}${Math.abs(n)}%` : t().same}</span>`; };
function card(p) {
  const o = p.ref ? { n: p.kind === 'exact' ? e(offers(p)[0].store) : t().shopsMid, v: p.ref } : null, min = Math.min(p.gov.mid, o?.v ?? Infinity), line = (k, n, v) => `<li class="${k}"><span>${n}</span><b class="num">${eur(v)}${v === min && o ? best : ''}</b></li>`;
  return `<article class="card"><div class="pic">${picture(p)}<span class="unit">${t().per(e(p.unit[S.lang]))}</span></div><h3><a href="#p-${e(p.id)}">${name(p)}</a></h3>
  <ul class="duo">${line('gov', t().state, p.gov.mid)}${o ? line('', o.n, o.v) : `<li><span>${t().noShop}</span></li>`}</ul><p class="tag">${gap(p)}</p><p class="upd">${t().upd(dmy(seen(p)))}</p>${addBtn(p)}</article>`;
}
const crumbs = (...l) => `<nav class="crumb" aria-label="breadcrumb">${l.filter(Boolean).map(([n, h]) => (h ? `<a href="#${h}">${n}</a>` : `<span aria-current="page">${n}</span>`)).join(icon('next'))}</nav>`;
const hits = q => { const w = fold(q).split(/\s+/).filter(Boolean); return p => !w.length || (x => w.every(y => x.includes(y)))(fold([p.name.el, p.name.en, p.q, CATS[p.cat]?.el, CATS[p.cat]?.en, SUBS[sub(p)]?.el].join(' '))); };
/** Every typed word begins a word of the product's own name. */
const starts = q => { const w = fold(q).split(/\s+/).filter(Boolean); return p => { const n = fold(`${p.name.el} ${p.name.en}`).split(/[^\p{L}\p{N}]+/u); return w.every(x => n.some(y => y.startsWith(x))); }; };
const SORT = { n: (a, b) => b.gov.n - a.gov.n, up: (a, b) => (diff(b) ?? -9) - (diff(a) ?? -9), down: (a, b) => (diff(a) ?? 9) - (diff(b) ?? 9), low: (a, b) => Math.min(a.gov.mid, a.ref ?? 1e9) - Math.min(b.gov.mid, b.ref ?? 1e9), name: (a, b) => a.name[S.lang].localeCompare(b.name[S.lang], S.lang) };
const searchBox = (id, v, ph) => `<form class="search" data-form="${id}" role="search"><input id="${id}" type="search" autocomplete="off" value="${e(v)}" placeholder="${ph}" aria-label="${ph}"><button aria-label="${t().go}">${glass}</button>${id === 'q' ? '<div id="sug" hidden></div>' : ''}</form>`;
/** Matching products under the search box while typing. */
function suggest() { const n = $('#sug'); if (!n) return; const l = S.q.trim().length > 1 ? D.products.filter(p => starts(S.q)(p)).sort(SORT.n).slice(0, 6) : []; n.hidden = !l.length; n.innerHTML = l.map(p => `<a href="#p-${e(p.id)}">${picture(p)}<span>${name(p)}</span><b class="num">${t().from} ${eur(Math.min(p.gov.mid, offers(p)[0]?.price ?? 1e9))}</b></a>`).join(''); }
const none = q => `<div class="panel lost">${mascot('look')}<h2>${t().noneT}</h2><p>${t().noneP(e(q))}</p><div class="inline"><a class="btn" href="#lines=${encodeURIComponent(q)}">${t().inLines}</a><a class="btn main" href="#claude=${encodeURIComponent(q)}">${t().askAdd}</a></div></div>`;
function browse(cat, q) {
  const base = D.products.filter(p => !cat || p.cat === cat).filter(hits(q)), f = S.f, shops = [...new Set(base.flatMap(p => p.retail.map(r => r.store)))].map(s => [s, base.filter(p => p.retail.some(r => r.store === s)).length]).sort((a, b) => b[1] - a[1]).slice(0, 10), subs = Object.keys(SUBS).filter(k => SUBS[k].cat === cat && base.some(p => sub(p) === k));
  const l = base.filter(p => (!f.sub || sub(p) === f.sub) && (!f.shop || p.retail.some(r => r.store === f.shop)) && (!f.side || (diff(p) != null && (f.side === 'up') === diff(p) > 0))).sort(SORT[S.sort]);
  const pick = (k, title, opts) => `<select data-f="${k}" aria-label="${title}">${opts.map(([v, n]) => `<option value="${e(v)}" ${f[k] === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`, title = q ? t().results(e(q)) : cat ? e(CATS[cat][S.lang]) : t().all2;
  if (!base.length) return `<section class="sec"><div class="wrap">${crumbs([t().cats, 'home'], [title])}${none(q)}</div></section>`;
  return `<section class="sec"><div class="wrap">${crumbs([t().cats, 'home'], [title])}<h1 class="sr">${title}</h1>
  ${subs.length > 1 ? `<div class="chips" role="radiogroup" aria-label="${t().subT}">${[['', t().any], ...subs.map(k => [k, `${SUBS[k][S.lang]} (${base.filter(p => sub(p) === k).length})`])].map(([v, n]) => `<label><input type="radio" name="f-sub" data-f="sub" value="${v}" ${f.sub === v ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>` : ''}
  <div class="tools">${pick('side', t().sideT, [['', t().all2], ['up', t().sideUp], ['down', t().sideDown]])}${shops.length ? pick('shop', t().shopT, [['', t().anyShop], ...shops.map(([s, c]) => [s, `${e(s)} (${c})`])]) : ''}<select id="sort" aria-label="${t().sort}">${[['n', t().sN], ['low', t().sLow], ['up', t().sUp], ['down', t().sDown], ['name', t().sName]].map(([v, n]) => `<option value="${v}" ${S.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select>${f.sub || f.shop || f.side ? `<button class="btn" data-clear>${t().clear}</button>` : ''}<span class="mute" id="count">${t().ofN(l.length, base.length)}</span></div>
  ${l.length ? `<div class="grid">${l.map(card).join('')}</div>` : `<div class="panel lost">${mascot('look')}<p>${t().noFit}</p></div>`}</div></section>`;
}
function home() {
  const n = c => D.products.filter(p => p.cat === c).length, solid = D.products.filter(p => p.ref && p.gov.n > 2), row = (title, l, href) => (l.length ? `<section class="sec row"><div class="wrap"><div class="head"><h2>${title}</h2><a href="${href}">${t().see}</a></div><div class="grid">${l.slice(0, 6).map(card).join('')}</div></div></section>` : '');
  return `<section class="sec"><div class="wrap"><div class="intro greet"><div><h1>${t().h1}</h1><p>${t().lead} <strong>${t().indep}</strong></p></div><div class="hey"><p>${t().hiM}</p>${mascot('hi')}</div></div>
  <h2 id="ch">${t().cats} <span class="mute">${t().products(D.products.length)}</span></h2><ul class="cats" aria-labelledby="ch">${Object.keys(CATS).filter(n).map(c => `<li><a href="#c-${c}">${catPicture(c)}<strong>${CATS[c][S.lang]}</strong><small>${t().products(n(c))}</small></a></li>`).join('')}</ul></div></section>
  ${row(t().bigUp, solid.filter(p => diff(p) > 0).sort(SORT.up), '#all=up')}${row(t().bigDown, solid.filter(p => diff(p) < 0).sort(SORT.down), '#all=down')}${poso()}`;
}
function poso() {
  const all = sum(() => true), ad = sum(x => x.ad), eur0 = n => new Intl.NumberFormat(loc(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n), part = (k, n, name) => `<li class="${k}"><i></i>${name} <b class="num">${eur0(n)}</b></li>`;
  return `<section class="sec row" id="posokanei"><div class="wrap"><div class="panel poso"><div class="sum"><h2>${t().pkT}</h2><p class="big num"><small>${t().pkUp}</small> ${eur0(all)}</p><p>${t().pkAll}</p><div class="split" aria-hidden="true"><span class="ad" style="flex:${ad}"></span><span style="flex:${all - ad}"></span></div><ul class="key">${part('ad', ad, t().pkAd)}${part('', all - ad, t().pkApp)}</ul></div>
  <div><ul class="costs">${COST.map(x => { const [n, d] = x[S.lang]; return `<li><div><strong>${n}</strong><p>${d}${x.date ? `, ${day(x.date)}` : ''}. <a href="${x.ada ? `https://diavgeia.gov.gr/decision/view/${encodeURIComponent(x.ada)}` : url(x.url)}">${x.ada ? t().pkSrc : x.source}</a></p></div><b class="num">${x.max ? `<small>${t().pkUp}</small> ` : ''}${eur0(x.eur)}</b></li>`; }).join('')}</ul><p class="mute">${t().pkNote(day(CHECKED))}</p></div></div></div></section>`;
}
const out = p => ['Skroutz|https://www.skroutz.gr/search?keyphrase=', 'BestPrice|https://www.bestprice.gr/search?q='].map(x => { const [n, u] = x.split('|'); return `<a href="${u}${encodeURIComponent(p.q)}">${n}</a>`; }).join(', ');
const canAsk = () => (api?.key) || (hosted?.shops && hosted.web);
function detail(p) {
  const low = Math.min(p.gov.mid, ...p.retail.map(r => r.price)), z = size(p), shop = (r, k, tile, n, note, v, at, more = '') => `<li class="shop ${k}">${tile}<div class="who"><strong>${n}</strong><p>${note}</p></div><div class="cost"><p class="top1">${v === low && p.retail.length ? `${t().best} ${best}` : ''}</p><b class="num">${eur(v)}</b>${z && S.per ? `<small class="num">${unitPrice(p, v)}</small>` : ''}<p class="upd">${at ? t().upd(dmy(at)) : ''}</p></div>${more}</li>`;
  const hist = p.gov.n > 2, rows = [...p.retail.map(r => [r.price, shop(r, '', chip(r.store), `<a href="${url(r.url)}">${e(r.store)}</a>`, e(r.title), r.price, r.at)]), [p.gov.mid, shop(p, 'state', stateChip, t().state, p.gov.n > 1 ? `${t().mid}, ${t().buys(p.gov.n)}` : t().one, p.gov.mid, p.buys[0]?.d, hist ? `<button class="bars" data-hist aria-label="${t().histB}">${icon('bars')}</button>` : '')]].sort((a, b) => a[0] - b[0]);
  const list = S.all ? p.buys : p.buys.slice(0, 20), k = sub(p), alt = D.products.filter(x => x.cat === p.cat && x.id !== p.id).sort((a, b) => (sub(b) === k) - (sub(a) === k) || b.gov.n - a.gov.n).slice(0, 6);
  return `<section class="sec"><div class="wrap">${crumbs([t().cats, 'home'], [e(CATS[p.cat]?.[S.lang]), `c-${e(p.cat)}`], k && [SUBS[k][S.lang], `c-${e(p.cat)}=${k}`], [name(p)])}
  <div class="duet"><div class="side"><div class="panel item"><div class="id"><div class="pic small">${picture(p)}</div><div><p class="mute">${t().prod}</p><h1>${name(p)}</h1></div>${z ? `<button class="switch" role="switch" aria-checked="${S.per}" data-per><span>€/${t().perU[z[1]]}</span><i></i></button>` : ''}</div>
    <div class="acts">${addBtn(p)}${hist ? `<button class="btn" data-hist>${icon('bars')}<span>${t().histB}</span></button>` : ''}</div>${photo(p.id) ? `<p class="upd">${photo(p.id).like ? `${t().like}. ` : ''}${credit(photo(p.id))}</p>` : ''}</div>
   <div class="panel"><div class="versus"><div>${stateChip}<b class="num">${eur(p.gov.mid)}</b><span>${t().state}, ${p.gov.n > 1 ? t().mid : t().one}</span></div><div class="c">${p.ref ? `<span class="chip shops" aria-hidden="true">${icon('list')}</span><b class="num">${eur(p.ref)}</b><span>${p.kind === 'exact' ? t().cheapest : t().middle}</span>` : `<b>–</b><span>${t().noShop}</span>`}</div></div>
    <p>${badge(p)} ${p.ref ? say(p) : ''}</p><p class="mute">${p.kind === 'exact' ? t().exact : t().spec} ${p.gov.n < 5 ? t().few : ''} ${t().vat(p.vat)}${p.note ? ` ${e(p.note[S.lang])}` : ''}${p.auto ? ` ${t().byClaude}.` : ''}</p>${p.kind === 'exact' && p.buys.some(b => !b.ok) ? `<p class="say bad">${t().unchecked}</p>` : ''}</div></div>
  <div class="main"><div class="head"><h2>${t().shops}</h2><span class="mute">${t().sortLow}</span></div><ul class="shops">${rows.map(x => x[1]).join('')}</ul>
   <p class="mute">${p.retail.length ? t().snap : t().noShop}</p><div class="inline" style="align-items:center">${canAsk() ? `<button class="btn" data-prices="${e(p.id)}" ${busy() ? 'disabled' : ''}>${p.retail.length ? t().refind : t().find}</button>` : ''}<span class="mute">${t().look} ${out(p)}</span></div><div data-work>${work()}</div></div></div>
  ${hist ? `<dialog id="hist" aria-labelledby="hh"><div class="dh"><h2 id="hh">${t().histB}</h2><button class="shut" data-shut aria-label="${t().close}">${icon('x')}</button></div><div class="db"><p>${t().hist}</p><div class="frame"><svg id="chart" role="img" aria-label="${t().hist}: ${eur(p.gov.lo)} – ${eur(p.gov.hi)}"></svg></div><div class="legend"><span>${stateChip} ${t().state}: ${t().dot}</span>${p.ref ? `<span><span class="chip shops" aria-hidden="true">${icon('list')}</span> ${t().shops}: ${t().lineL}</span>` : ''}</div><div class="stats small">${[[p.gov.lo, t().lowest], [p.gov.mid, t().middleW], [p.gov.hi, t().highest]].map(([x, y]) => `<div><b class="num">${eur(x)}</b><span>${y}</span></div>`).join('')}</div></div></dialog>` : ''}
  <div class="panel"><h2>${t().src}</h2><table class="stack"><thead><tr><th>${t().date}</th><th>${t().body}</th><th class="r">${t().qty}</th><th class="r">${t().price}</th><th>${t().source}</th></tr></thead><tbody>${list.map(b => `<tr><td class="num" data-l="${t().date}">${day(b.d)}</td><td class="wide" data-l="${t().body}"><div><strong>${e(b.org)}</strong><p>${e(b.desc)}${b.sup ? `<br>${t().supplier}: ${e(b.sup)}` : ''}</p>${b.ok ? `<p>${t().checked} ${b.note ? e(b.note[S.lang]) : ''}</p>` : ''}</div></td><td class="r num" data-l="${t().qty}">${num(b.q)}</td><td class="r num" data-l="${t().price}"><strong>${eur(b.gross)}</strong></td><td data-l="${t().source}"><div>${links(b.adam, b.ada)}</div></td></tr>`).join('')}</tbody></table>${list.length < p.buys.length ? `<div><button class="btn" data-all>${t().showAll(p.buys.length)}</button></div>` : ''}</div>
  ${alt.length ? `<h2>${t().alt}</h2><div class="grid">${alt.map(card).join('')}</div>` : ''}</div></section>`;
}
const links = (adam, ada = []) => `<a href="https://cerpp.eprocurement.gov.gr/khmdhs-opendata/contract/attachment/${encodeURIComponent(adam)}">${t().contract}</a>${ada.map(a => `<br><a href="https://diavgeia.gov.gr/decision/view/${encodeURIComponent(a.id)}">Διαύγεια${t().dv[a.t] ? `: ${t().dv[a.t]}` : ''}</a>`).join('')}`;
function chart(p) {
  const s = $('#chart'); if (!s?.clientWidth) return; const W = s.clientWidth, H = 230, l = 58, b = H - 26, max = Math.max(p.gov.hi, p.ref || 0) * 1.12, ds = p.buys.map(x => +new Date(x.d)), a = Math.min(...ds), z = Math.max(...ds, a + 864e5), x = d => l + 8 + (d - a) / (z - a) * (W - l - 20), y = v => b - v / max * (b - 14);
  const step = [.05, .1, .2, .5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].find(q => max / q <= 5) || max / 4; let g = '';
  for (let v = 0; v <= max; v += step) g += `<line x1="${l}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${new Intl.NumberFormat(loc(), { style: 'currency', currency: 'EUR', maximumFractionDigits: step < 1 ? 2 : 0, minimumFractionDigits: step < 1 ? 2 : 0 }).format(v)}</text>`;
  const m = { month: 'short', year: 'numeric' }, iso = d => new Date(d).toISOString().slice(0, 10);
  s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.style.height = H + 'px';
  for (let i = 0; i < 9; i++) { const v = l + (W - l) * i / 8; g += `<line x1="${v}" x2="${v}" y1="14" y2="${b}" stroke="var(--line)"/>`; }
  s.innerHTML = g + p.buys.map(q => `<circle cx="${x(+new Date(q.d))}" cy="${y(q.gross)}" r="5" fill="var(--state)" fill-opacity=".65"><title>${day(q.d)}, ${eur(q.gross)}, ${e(q.org)}</title></circle>`).join('') + (p.ref ? `<line x1="${l}" x2="${W}" y1="${y(p.ref)}" y2="${y(p.ref)}" stroke="var(--shop)" stroke-width="3"/>` : '') + `<text x="${l}" y="${H - 4}">${day(iso(a), m)}</text><text x="${W}" y="${H - 4}" text-anchor="end">${day(iso(z), m)}</text>`;
}
/** What the list costs at the State's prices and at each shop that has any of it. */
function totals(l) {
  const by = new Map(); let state = 0, combo = 0, sold = 0;
  for (const [p, q] of l) { state += p.gov.mid * q; const o = offers(p); if (o.length) { combo += o[0].price * q; sold++; } for (const r of o) { const x = by.get(r.store) || by.set(r.store, { s: r.store, n: 0, sum: 0, gov: 0 }).get(r.store); x.n++; x.sum += r.price * q; x.gov += p.gov.mid * q; } }
  return { state, combo, sold, shops: [...by.values()].filter((x, _, a) => x.n * 2 >= Math.max(...a.map(y => y.n))).sort((a, b) => b.n - a.n || a.sum - b.sum) };
}
const entries = l => Object.entries(l.items).map(([id, q]) => [D.products.find(p => p.id === id), q]).filter(x => x[0]);
function listsPage() {
  return `<section class="sec"><div class="wrap narrow"><h1 class="sr">${t().nLists}</h1>${S.lists.length < 5 ? `<button class="make" data-newlist><i>${icon('plus')}</i><span>${t().mkList}</span></button>` : ''}
  <ul class="lists">${S.lists.map((x, i) => { const l = entries(x), z = totals(l), b = z.shops.filter(y => y.n === z.sold)[0]; return `<li><a href="#list-${i}"><span class="tile">${icon('note')}</span><div><strong>${e(lname(x, i))} (${l.length})</strong><p>${t().best}: ${b ? `${eur(b.sum)}, ${e(b.s)}` : z.sold ? `${eur(z.combo)}, ${t().mixed}` : '—'}</p><p>${t().state}: ${l.length ? eur(z.state) : '—'}</p></div>${icon('next')}</a></li>`; }).join('')}</ul></div></section>`;
}
function basket() {
  const l = entries(cur()), z = totals(l), row = (ch, n, note, sum, k = '') => `<li class="${k}">${ch}<div><strong>${n}</strong><p>${note}</p></div><div class="n"><b class="num">${eur(sum)}</b></div></li>`;
  return `<section class="sec"><div class="wrap">${crumbs([t().nLists, 'lists'], [e(lname(cur(), S.cur))])}<div class="head"><h1>${e(lname(cur(), S.cur))} <span class="mute">${t().products(l.length)}</span></h1><div class="inline"><input class="in" id="lname" maxlength="40" value="${e(cur().name)}" placeholder="${t().nameList}" aria-label="${t().nameList}"><button class="btn" data-dellist>${t().delList}</button></div></div>
  ${l.length ? `<div class="two"><div class="panel"><ul class="offers items">${l.map(([p, q]) => `<li><span class="pic mini">${picture(p)}</span><div><a href="#p-${e(p.id)}"><strong>${name(p)}</strong></a><p>${t().state} ${eur(p.gov.mid)} · ${p.retail.length ? `${e(offers(p)[0].store)} ${eur(offers(p)[0].price)}` : t().noShop}</p></div><div class="qty"><button class="btn plus" data-dec="${e(p.id)}" aria-label="${t().dec(name(p))}">−</button><output>${q}</output><button class="btn plus" data-inc="${e(p.id)}" aria-label="${t().inc(name(p))}">+</button></div></li>`).join('')}</ul></div>
  <div class="panel"><h2>${t().totals}</h2><ul class="offers">${row(stateChip, t().state, t().has(l.length, l.length), z.state, 'state')}${z.shops.slice(0, 8).map(x => row(chip(x.s), e(x.s), `${t().has(x.n, l.length)}. ${t().same2(eur(x.gov))}`, x.sum)).join('')}${z.shops.length > 1 ? row(`<span class="chip shops" aria-hidden="true">${icon('list')}</span>`, t().combo, t().has(z.sold, l.length), z.combo) : ''}</ul><p class="mute">${t().totNote}</p></div></div>` : `<div class="panel lost">${mascot('list')}<h2>${t().bE}</h2><p>${t().bEP}</p><div class="inline"><a class="btn main" href="#home">${t().bGo}</a></div></div>`}</div></section>`;
}
const linesList = () => { const r = S.lines; if (!r) return ''; if (r.wait) return `<p>${t().loading}</p>`; if (r.off) return `<p class="say bad">${t().lOff}</p>`; if (!r.lines.length) return `<p>${t().lNone}</p>`;
  return `<p class="mute">${t().lN(num(r.lines.length), num(r.total))}. ${t().lNote}</p><table class="stack"><thead><tr><th>${t().date}</th><th>${t().body}</th><th class="r">${t().qty}</th><th class="r">${t().lNet}</th><th>${t().source}</th></tr></thead><tbody>${r.lines.map(x => `<tr><td class="num" data-l="${t().date}">${day(x.d)}</td><td class="wide" data-l=""><div><strong>${e(x.desc)}</strong><p>${e(x.org)}</p></div></td><td class="r num" data-l="${t().qty}">${num(x.q)} ${e(x.unit)}</td><td class="r num" data-l="${t().lNet}"><strong>${eur(x.net)}</strong></td><td data-l="${t().source}"><div>${links(x.adam, x.ada ? [{ id: x.ada }] : [])}</div></td></tr>`).join('')}</tbody></table>`; };
const linesPage = () => `<section class="sec"><div class="wrap"><h1>${t().lT}</h1><p>${t().lP(num(D.stats.shown || D.stats.lines || 0))}</p>${searchBox('lq', S.lq, t().lPh)}<div class="panel" id="lines" ${S.lines ? '' : 'hidden'}>${linesList()}</div></div></section>`;
async function runLines() {
  const w = S.lq.split(/\s+/).filter(x => x.length > 1); if (!w.length) { S.lines = null; return draw(); } S.lines = { wait: 1 }; draw(); const q = S.lq;
  try { const r = await L.find(w.map(x => [x]), 60); if (q === S.lq) S.lines = r; } catch { S.lines = { off: 1 }; } if (location.hash.startsWith('#lines')) draw();
}
const busy = () => S.job && !S.job.done;
const work = () => (busy() ? `<div class="work"><span class="spin"></span><div><strong>${t().st[S.job.step] || t().st.start}…</strong>${S.job.detail && typeof S.job.detail === 'string' ? `<p class="mute">${e(S.job.detail)}</p>` : ''}</div></div>` : '') + (S.out ? `<div class="say ${S.out.bad ? 'bad' : ''}">${S.out.text}${S.out.id ? ` <a href="#p-${e(S.out.id)}">${t().open}</a>` : ''}</div>` : '');
function claude() {
  const can = api ? api.key : hosted?.add, note = api ? '' : hosted?.add ? `${t().cHere} ${t().cSelf}` : !ready ? t().loading : window.claude ? t().cOff : t().cStatic;
  return `<section class="sec"><div class="wrap"><h1>${t().cT}</h1><div class="two"><div class="panel"><p>${t().cP}</p><form class="inline" data-form="add"><input class="in" id="addq" maxlength="120" autocomplete="off" value="${e(S.aq || '')}" placeholder="${t().cPh}" aria-label="${t().cPh}"><button class="btn main" ${can && !busy() ? '' : 'disabled'}>${t().cGo}</button></form><div data-work>${work()}</div>${note ? `<p class="mute">${note}</p>` : ''}${api?.key ? `<div class="inline"><button class="btn" data-job="refresh" ${busy() ? 'disabled' : ''}>${t().rNow}</button><button class="btn" data-job="discover" ${busy() ? 'disabled' : ''}>${t().dNow}</button></div>` : ''}</div>
  ${api ? `<div class="panel"><h2>${t().kT}</h2>${api.key && !S.newKey ? `<p>✓ ${t().kOk}</p><div class="inline"><button class="btn" data-key="new">${t().kNew}</button><button class="btn" data-key="del">${t().kDel}</button></div>` : `<form class="inline" data-form="key"><input class="in" id="key" type="password" autocomplete="off" spellcheck="false" placeholder="${t().kPh}" aria-label="${t().kT}"><button class="btn main">${t().kSave}</button></form><p><a href="https://platform.claude.com/settings/keys">${t().kGet}</a></p>`}<p class="mute">${t().kP}</p>${S.keyMsg ? `<p class="say bad">${t().why[S.keyMsg]}</p>` : ''}
   <h2>${t().aT}</h2><label class="check"><input type="checkbox" id="auto" ${api.auto ? 'checked' : ''} ${api.key ? '' : 'disabled'}><span>${t().aOn}</span></label><div class="field"><label for="budget">${t().bud}</label><input class="in" id="budget" type="number" min="0" max="100" step="0.5" value="${api.budget}"><p class="mute">${t().budP(api.spent, api.budget)}</p></div><div class="field"><label for="model">${t().model}</label><select id="model">${api.models.map(m => `<option ${m === api.model ? 'selected' : ''}>${e(m)}</option>`).join('')}</select></div></div>
   ${api.runs.length ? `<div class="panel"><h2>${t().runs}</h2><ul class="list">${api.runs.map(r => `<li><strong>${t().jobs[r.job] || e(r.job)}${r.arg && r.job === 'add' ? `: ${e(r.arg)}` : ''}</strong><span class="num">$${r.spent}</span><p>${day(r.at.slice(0, 10))}${r.why ? ` · ${t().why[r.why] || ''}` : ''}</p></li>`).join('')}</ul></div>` : ''}` : ''}</div></div></section>`;
}
const credit = c => `${t().photo}: <a href="${url(c.source)}">${e(c.by)}</a>, <a href="${url(c.terms)}">${e(c.licence)}</a>`;
function about(open) {
  const s = D.stats, row = (id, h, b) => `<details ${open === id ? 'open' : ''}><summary>${h}${icon('next')}</summary><div>${b}</div></details>`, link = (h, x) => `<a class="rowlink" href="#${h}">${x}${icon('next')}</a>`;
  const pics = Object.entries(PHOTOS).map(([id, c]) => { const p = D.products.find(x => x.id === id); return `<li>${p ? `${name(p)}. ` : id.startsWith('cat-') ? `${CATS[id.slice(4)][S.lang]}. ` : ''}${credit(c)}</li>`; });
  return `<section class="sec"><div class="wrap"><h1 class="sr">${t().nAbout}</h1><div class="acc">${row('info', t().abInfo, `<div class="meet">${mascot('hi')}<p>${t().abM}</p></div><p>${t().lead}</p><p>${t().foot}</p>${s.contracts ? `<p>${t().data(num(s.contracts), num(s.lines), num(s.decisions), day(D.period.from), day(D.period.to))}</p>` : ''}<p><a href="https://github.com/Stillbadatlinux/PosoKostizei">${t().abCode}</a></p>`)}
  ${row('how', t().nMethod, t().m.map(([h, p]) => `<h2>${h}</h2><p>${p}</p>`).join(''))}${link('claude', t().cT)}${link('all', t().all2)}${pics.length ? row('photos', t().credits, `<p>${t().cropped}</p><ul class="credits">${pics.join('')}</ul>`) : ''}${row('privacy', t().abPriv, `<p>${t().privacy}</p>`)}</div></div></section>`;
}

function draw() {
  if (!D) return; const h = decodeURIComponent(location.hash.slice(1)), p = h.startsWith('p-') && D.products.find(x => x.id === h.slice(2)), ck = h.slice(2).split('=')[0], cat = h.startsWith('c-') && CATS[ck] ? ck : '', li = /^list-\d$/.test(h), page = p ? 'p' : cat ? 'c' : li ? 'list' : h.split('=')[0], homey = !['p', 'c', 'lists', 'list', 'basket', 'lines', 'claude', 'method', 'about', 'all', 's'].includes(page);
  document.documentElement.lang = S.lang; const f = document.activeElement?.id, at = f && [document.activeElement.selectionStart, document.activeElement.value];
  app.innerHTML = p ? detail(p) : page === 'lists' || page === 'basket' ? listsPage() : page === 'list' ? basket() : page === 'all' || cat ? browse(cat, '') : page === 's' ? browse('', S.q) : page === 'lines' ? linesPage() : page === 'claude' ? claude() : page === 'method' || page === 'about' ? about(page === 'method' ? 'how' : S.about) : home(); if (p && S.hist && $('#hist')) { $('#hist').showModal(); chart(p); }
  const n = S.lists.reduce((a, x) => a + entries(x).length, 0), at2 = homey || p || cat || page === 's' || page === 'all' ? 'home' : /^(list|basket)/.test(page) ? 'lists' : /^(method|claude)$/.test(page) ? 'about' : page, c = n ? ` <span class="count">${n}</span>` : '';
  const items = [['home', t().nHome, 'home'], ['lists', t().nLists, 'note', c], ['lines', t().nLines, 'lines'], ['about', t().nAbout, 'method']].map(([k, x, i, extra = '']) => `<a href="#${k}" ${k === at2 ? 'aria-current="page"' : ''}>${icon(i)}<span>${x}${extra}</span></a>`).join('');
  $('#nav').innerHTML = items; $('#tabs').innerHTML = items; $('#lang').textContent = S.lang === 'el' ? 'EN' : 'ΕΛ'; $('#lang').setAttribute('aria-label', t().other); $('#find').innerHTML = searchBox('q', S.q, t().ph); $('#foot').innerHTML = `${t().foot} <a href="#method">${t().nMethod}</a>`;
  const back = f && document.getElementById(f); if (back) { back.focus({ preventScroll: true }); if (at[1] != null && 'value' in back && back.tagName === 'INPUT') { back.value = at[1]; try { back.setSelectionRange(at[0], at[0]); } catch {} } }
}
const progress = () => document.querySelectorAll('[data-work]').forEach(n => (n.innerHTML = work()));
let timer; const toast = m => { const n = $('#toast'); n.textContent = m; n.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => n.classList.remove('on'), 1800); };
const saveB = () => { store.set('lists', S.lists); draw(); };

// ---- Claude: local server or hosted page ----
const post = async (path, b) => { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); return { ok: r.ok, ...(await r.json()) }; };
const load = async () => { const r = await fetch('data.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('data'); D = await r.json(); await L.meta().then(m => (D.stats.shown = m.n)).catch(() => {}); };
async function poll(n) {
  try { api = await (await fetch('api/status')).json(); } catch { S.job = null; S.out = { bad: 1, text: t().why.other }; return draw(); }
  S.job = api.job; const over = api.last?.n >= n; if (!over && busy()) { progress(); return setTimeout(poll, 1500, n); }
  const r = over && api.last.result; if (busy()) setTimeout(poll, 1500, S.job.n); if (r) { await load().catch(() => {}); const shown = D.products.some(p => p.id === r.id); S.out = r.why ? { bad: r.why !== 'exists', text: t().why[r.why] || t().why.other, id: shown && r.id } : { text: r.buys ? t().doneAdd(r.buys, r.shops) + (shown ? '' : ' ' + t().why.held) : t().done, id: r.buys && shown && r.id }; if (r.buys) S.aq = ''; } draw();
}
async function job(kind, arg) {
  if (busy()) return; S.out = null; S.job = { step: 'start' }; draw();
  if (api) { const r = await post('api/jobs', { job: kind, arg }).catch(() => ({ why: 'other' })); if (!r.ok) { S.job = null; S.out = { bad: 1, text: t().why[r.why] || t().why.other }; return draw(); } return poll(r.job.n); }
  const step = s => { S.job.step = s; progress(); };
  try {
    if (kind === 'add') { const { product, saved } = await hosted.add(arg, D.products, step); D.products = [...D.products.filter(p => p.id !== product.id), product]; S.aq = ''; S.out = { text: t().doneAdd(product.gov.n, product.retail.length) + (saved ? '' : ' ' + t().why.save), id: product.id }; }
    else { const p = D.products.find(x => x.id === arg); step('shops'); const found = await hosted.shops(p); if (!found.length) throw { why: 'noprice' }; reprice(arg, found); const ok = await hosted.keep(`retail/${arg}`, { prices: found }); S.out = { text: ok ? t().done : t().why.save }; }
  } catch (x) { S.out = { bad: 1, text: t().why[x.why] || t().why.other }; }
  S.job = null; draw();
}
function reprice(id, prices) { const i = D.products.findIndex(p => p.id === id); if (i < 0) return; const p = D.products[i], { retail, ref } = compare(p.kind, [], prices); D.products[i] = { ...p, retail, ref }; }
/** Stored documents are shared data: check their shape before drawing them. */
const good = p => p && typeof p.id === 'string' && CATS[p.cat] && p.name?.el && p.name?.en && p.unit?.el && p.gov?.n > 0 && [p.gov.mid, p.gov.lo, p.gov.hi, p.gov.n, p.vat].every(Number.isFinite) && (p.ref === null || Number.isFinite(p.ref)) && Array.isArray(p.buys) && p.buys.every(b => Number.isFinite(b.gross) && Number.isFinite(b.q) && Array.isArray(b.ada)) && Array.isArray(p.retail) && p.retail.every(r => Number.isFinite(r.price));

document.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
  if (b.id === 'lang') { S.lang = S.lang === 'el' ? 'en' : 'el'; store.set('lang', S.lang); draw(); } else if ('all' in d) { S.all = true; draw(); }
  else if (d.add) { const l = cur().items, on = l[d.add]; if (!on && Object.keys(l).length >= 50) return toast(t().full); on ? delete l[d.add] : (l[d.add] = 1); toast(`${on ? t().tRem : t().tAdd}: ${lname(cur(), S.cur)}`); const sel = `[data-add="${CSS.escape(d.add)}"]`; saveB(); $(sel)?.focus({ preventScroll: true }); }
  else if (d.inc) { cur().items[d.inc]++; saveB(); $(`[data-inc="${CSS.escape(d.inc)}"]`)?.focus(); } else if (d.dec) { if (--cur().items[d.dec] < 1) delete cur().items[d.dec]; saveB(); $(`[data-dec="${CSS.escape(d.dec)}"]`)?.focus(); }
  else if ('hist' in d) { S.hist = true; draw(); } else if ('shut' in d) $('#hist').close(); else if ('per' in d) { S.per = !S.per; draw(); $('[data-per]')?.focus(); }
  else if ('newlist' in d) { S.lists.push({ name: '', items: {} }); store.set('lists', S.lists); location.hash = `list-${S.lists.length - 1}`; } else if ('dellist' in d) { S.lists.splice(S.cur, 1); if (!S.lists.length) S.lists.push({ name: '', items: {} }); S.cur = 0; store.set('lists', S.lists); location.hash = 'lists'; }
  else if ('clear' in d) { S.f = { sub: '', shop: '', side: '' }; draw(); }
  else if (d.prices) job('prices', d.prices); else if (d.job) job(d.job); else if (d.key === 'new') { S.newKey = true; draw(); $('#key').focus(); } else if (d.key === 'del') settings({ apiKey: '' }); });
async function settings(b) { S.keyMsg = null; const r = await post('api/settings', b).catch(() => ({ why: 'other' })); if (r.ok) { api = r; S.newKey = false; const k = $('#key'); if (k) k.value = ''; } else S.keyMsg = r.why || 'other'; draw(); }
document.addEventListener('submit', ev => { ev.preventDefault(); const f = ev.target.dataset.form;
  if (f === 'q') { const q = $('#q').value.trim(); if (!q) return; $('#q').blur(); location.hash = `s=${encodeURIComponent(q)}`; } else if (f === 'lq') { const q = $('#lq').value.trim(); if (q === S.lq) runLines(); else location.hash = `lines=${encodeURIComponent(q)}`; }
  else if (f === 'add') { const q = $('#addq').value.trim(); S.aq = q; q.length < 3 ? (S.out = { bad: 1, text: t().why.vague }, draw()) : job('add', q); } else if (f === 'key') settings({ apiKey: $('#key').value.trim() }); });
document.addEventListener('input', ev => { if (ev.target.id === 'q') { S.q = ev.target.value; suggest(); } });
document.addEventListener('focusin', ev => { if (!ev.target.closest('.search')) { const n = $('#sug'); if (n) n.hidden = true; } });
document.addEventListener('pointerdown', ev => { if (!ev.target.closest('.search')) { const n = $('#sug'); if (n) n.hidden = true; } });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { const n = $('#sug'); if (n) n.hidden = true; } });
document.addEventListener('close', ev => { if (ev.target.id === 'hist') { S.hist = false; $('.acts [data-hist]')?.focus({ preventScroll: true }); } }, true);
document.addEventListener('click', ev => { if (ev.target.id === 'hist') ev.target.close(); });
document.addEventListener('change', ev => { const x = ev.target; if (x.id === 'sort') { S.sort = x.value; draw(); } else if (x.dataset.f) { S.f[x.dataset.f] = x.value; const k = x.dataset.f, v = x.value; draw(); [...document.querySelectorAll(`[data-f="${k}"]`)].find(n => n.value === v)?.focus({ preventScroll: true }); } else if (x.id === 'lname') { cur().name = x.value.trim(); saveB(); } else if (x.id === 'auto') settings({ auto: x.checked }); else if (x.id === 'budget' && x.value !== '') settings({ budget: +x.value }); else if (x.id === 'model') settings({ model: x.value }); });
function route() { const h = decodeURIComponent(location.hash.slice(1)), v = h.includes('=') ? h.slice(h.indexOf('=') + 1) : null; S.all = S.hist = false; S.f = { sub: h.startsWith('c-') && SUBS[v]?.cat ? v : '', shop: '', side: '' }; if (/^list-\d$/.test(h)) { S.cur = Math.min(+h.slice(5), S.lists.length - 1); } S.q = h.startsWith('s=') ? v : ''; if (h.startsWith('all=')) S.sort = v === 'up' ? 'up' : 'down'; if (!busy()) S.out = null; if (h.startsWith('lines=')) { S.lq = v; runLines(); } else if (h.startsWith('claude=')) S.aq = v; draw(); scrollTo(0, 0); }
addEventListener('hashchange', route); let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { const p = D?.products.find(x => location.hash === `#p-${x.id}`); if (p) chart(p); }, 100); });

try { await load(); route(); } catch { app.innerHTML = `<section class="sec"><div class="wrap"><h1>${t().h1}</h1><p>${t().lOff}</p></div></section>`; }
if (D && !window.claude?.use) { api = await fetch('api/status').then(r => (r.ok ? r.json() : null)).then(j => (j?.server ? j : null)).catch(() => null); ready = true; if (api?.job && !api.job.done) poll(api.job.n); draw(); }
else if (D) {
  hosted = await connect(); ready = true; draw();
  hosted?.db?.collection('products').onSnapshot(s => { const l = s.docs.map(d => d.data()).filter(good); if (l.length) { const ids = new Set(l.map(p => p.id)); D.products = [...D.products.filter(p => !ids.has(p.id)), ...l]; if (!busy()) draw(); } }, () => {});
  hosted?.db?.collection('retail').onSnapshot(s => { s.docs.forEach(d => { const l = d.data().prices; if (Array.isArray(l) && l.length && l.every(r => Number.isFinite(r.price))) reprice(d.id, l); }); if (s.docs.length && !busy()) draw(); }, () => {});
}
