// Full-text search over every imported contract line.
import { tx } from './db.mjs';
import { latin } from './text.mjs';

/** Adds contracts that are not indexed yet. Text is stored in the Latin look-alike form, so "Α4" typed on a Greek keyboard is found. */
export function index(db) {
  db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS item USING fts5(t, adam UNINDEXED, n UNINDEXED);
    CREATE TABLE IF NOT EXISTS indexed(adam TEXT PRIMARY KEY) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS decision_adam ON decision(adam);`);
  const put = db.prepare('INSERT INTO item(t, adam, n) VALUES(?,?,?)'), mark = db.prepare('INSERT OR IGNORE INTO indexed VALUES(?)');
  const rows = db.prepare('SELECT adam, n, descr FROM line WHERE adam NOT IN (SELECT adam FROM indexed)').all();
  tx(db, () => { for (const r of rows) { put.run(latin(r.descr), r.adam, r.n); mark.run(r.adam); } });
  return rows.length;
}

/** `words` is a list of groups; a line must hold a word starting with at least one stem of every group. */
export function query(words) {
  const stem = w => { const parts = latin(w).match(/[\p{L}\p{N}]+/gu) || []; return parts.length ? `"${parts.join(' ')}"*` : null; };
  return words.map(g => g.map(stem).filter(Boolean)).filter(g => g.length).map(g => `(${g.join(' OR ')})`).join(' AND ');
}

export function find(db, words, { cpv = [], limit = 400 } = {}) {
  const q = query(words); if (!q) return [];
  const codes = cpv.map(c => String(c).replace(/\D/g, '').slice(0, 8)).filter(Boolean);
  const where = codes.length ? `AND (${codes.map(() => "(' ' || l.cpv) LIKE ?").join(' OR ')})` : '';
  return db.prepare(`SELECT DISTINCT l.adam, l.n, l.cpv, l.descr, l.unit, l.qty, l.net, l.lump, c.date, c.org, c.supplier, c.ada, c.award
    FROM item JOIN line l ON l.adam = item.adam AND l.n = item.n JOIN contract c ON c.adam = l.adam
    WHERE item MATCH ? AND c.live = 1 ${where} ORDER BY c.date DESC LIMIT ?`).all(q, ...codes.map(c => `% ${c}%`), limit);
}
