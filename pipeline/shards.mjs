// Every imported line as small static files, so the page can search the whole register without a server.
//   site/lines/i-X.json  words starting with X → line numbers (as differences, newest first)
//   site/lines/N.json    3,000 lines each
import fs from 'node:fs';
import { open } from './db.mjs';
import { latin } from './text.mjs';
import { round } from './prices.mjs';
const DIR = 'site/lines', SIZE = 3000;
// Free text can mention a person: a patient, a tradesman, a private client. Those lines stay in the database and are not put on the page.
const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const FIRST = '(?:ΓΕΩΡΓΙ|ΙΩΑΝΝ|ΔΗΜΗΤΡΙ|ΚΩΝΣΤΑΝΤΙΝ|ΝΙΚΟΛΑ|ΠΑΝΑΓΙΩΤ|ΑΘΑΝΑΣΙ|ΒΑΣΙΛΕΙ|ΒΑΣΙΛΙΚ|ΕΥΑΓΓΕΛ|ΑΝΑΣΤΑΣΙ|ΑΝΤΩΝΙ|ΕΜΜΑΝΟΥΗΛ|ΘΕΟΔΩΡ|ΣΤΥΛΙΑΝ|ΑΛΕΞΑΝΔΡ|ΧΑΡΑΛΑΜΠ|ΕΛΕΝ|ΑΙΚΑΤΕΡΙΝ|ΜΑΡΙ|ΣΩΤΗΡΙ|ΚΥΡΙΑΚ)(?:ΟΣ|ΟΥ|ΗΣ|Η|ΑΣ|Α|Ο)|ΜΙΧΑΗΛ|ΣΠΥΡΙΔΩΝ(?:ΑΣ|Α|ΟΣ)?|ΑΝΔΡΕΑΣ?|ΗΛΙΑΣ|(?:ΧΡΗΣΤ|ΠΕΤΡ|ΑΠΟΣΤΟΛ)(?:ΟΣ|ΟΥ)';
// A first name next to another capitalised word, unless it is a saint, a place, a street or an institution.
const NAMED = new RegExp(`(?<!\\p{L})(?:${FIRST})(?!\\p{L})`, 'gu');
const PLACE = /(ΑΓ|ΑΓΙ\p{L}*|ΔΗΜ\p{L}*|Δ|Κ|Τ|ΔΕ|ΤΚ|ΔΚ|Ν|ΝΟΣ\p{L}*|ΓΝ\p{L}*|ΟΔΟ\p{L}*|ΣΧΟΛ\p{L}*|ΙΕΡ\p{L}*|ΝΑΟ\p{L}*|ΚΟΙΝΟΤ\p{L}*|ΟΙΚΙΣΜ\p{L}*|ΠΛΑΤΕΙ\p{L}*|ΙΔΡΥΜ\p{L}*|ΜΟΥΣΕΙ\p{L}*|ΛΙΜ\p{L}*|ΝΗΣ\p{L}*)$/u;
const named = s => [...s.matchAll(NAMED)].some(m => { const w = s.slice(0, m.index).match(/\p{L}+/gu)?.slice(-2) || []; return !w.some(x => PLACE.test(x)) && /\p{L}{4,}/u.test(s.slice(0, m.index).slice(-14) + s.slice(m.index + m[0].length, m.index + m[0].length + 14)); });
export const personal = s => { const p = plain(s); return /ΑΣΘΕΝ|ΑΜΚΑ|Α\.?Μ\.?Κ\.?Α|ΑΦΜ|Α\.Φ\.Μ|ΔΙΚΑΙΟΥΧΟ[ΣΥ] |ΚΥΡΙΟΥ |(^|\s)(ΤΟΥ|ΤΗΣ|ΤΟΝ|ΤΗΝ|ΣΤΟΝ|ΣΤΗΝ) Κ(ΟΥ|ΑΣ|\.)(?=\s|$)|\d{9,}|@|69\d{8}/.test(p) || named(p); };
export const words = s => [...new Set(latin(s).match(/[\p{L}\p{N}]{2,}/gu) || [])].map(w => w.slice(0, 14));
export function shards(rows) {
  const files = {}, index = {}; let n = 0, orgs = [], part = [];
  const flush = () => { if (part.length) files[`${Math.floor((n - 1) / SIZE)}.json`] = { orgs, lines: part }; orgs = []; part = []; };
  for (const r of rows) {
    if (!r.descr || personal(r.descr)) continue;
    let o = orgs.indexOf(r.org); if (o < 0) o = orgs.push(r.org) - 1;
    part.push([r.date, o, r.descr.replace(/\s+/g, ' ').slice(0, 140), r.unit || '', round(r.qty), round(r.net), r.adam, r.n, r.link || '', r.lump ? 1 : 0]);
    for (const w of words(r.descr.slice(0, 140))) ((index[w[0]] ??= Object.create(null))[w] ??= []).push(n);
    if (++n % SIZE === 0) flush();
  }
  flush();
  const first = Object.keys(index).sort();
  first.forEach(c => { for (const w in index[c]) index[c][w] = index[c][w].map((x, i, a) => (i ? x - a[i - 1] : x)); files[`i-${c.codePointAt(0).toString(16)}.json`] = index[c]; });
  return { files, meta: { n, size: SIZE, first: first.map(c => c.codePointAt(0).toString(16)) } };
}
if (import.meta.main ?? process.argv[1]?.endsWith('shards.mjs')) {
  const db = open(); db.exec('CREATE INDEX IF NOT EXISTS decision_adam ON decision(adam)');
  const rows = db.prepare(`SELECT l.adam, l.n, l.descr, l.unit, l.qty, l.net, l.lump, c.date, c.org, coalesce((SELECT ada FROM decision d WHERE d.adam = c.award LIMIT 1), substr(c.ada, 1, instr(c.ada || ' ', ' ') - 1)) link
    FROM line l JOIN contract c ON c.adam = l.adam WHERE c.live = 1 AND l.net > 0 AND substr(l.cpv, 1, 3) <> '331' AND substr(l.cpv, 1, 3) <> '336' ORDER BY c.date DESC, l.adam, l.n`).iterate();
  const { files, meta } = shards(rows); fs.mkdirSync(DIR, { recursive: true });
  for (const f of fs.readdirSync(DIR)) if (/^(i-[0-9a-f]+|\d+|meta)\.json$/.test(f) && !files[f]) fs.unlinkSync(`${DIR}/${f}`);
  for (const [f, x] of Object.entries({ ...files, 'meta.json': meta })) fs.writeFileSync(`${DIR}/${f}`, JSON.stringify(x));
  console.log(meta.n, 'lines in', Object.keys(files).length, 'files,', Math.round(Object.keys(files).reduce((s, f) => s + fs.statSync(`${DIR}/${f}`).size, 0) / 1e5) / 10, 'MB; largest', Math.round(Math.max(...Object.keys(files).map(f => fs.statSync(`${DIR}/${f}`).size)) / 1e3), 'KB');
}
