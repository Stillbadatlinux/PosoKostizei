// One SQLite file holds both registers, so any product can be searched without downloading again.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
export function open(file = 'data/raw/registers.db') {
  if (file !== ':memory:') fs.mkdirSync('data/raw', { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=20000;
    CREATE TABLE IF NOT EXISTS decision(ada TEXT PRIMARY KEY, type TEXT, date TEXT, org TEXT, subject TEXT, amount REAL, cpv TEXT, supplier TEXT, adam TEXT) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS org(id TEXT PRIMARY KEY, name TEXT) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS contract(adam TEXT PRIMARY KEY, date TEXT, org TEXT, supplier TEXT, title TEXT, net REAL, ada TEXT, award TEXT, live INTEGER) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS line(adam TEXT, n INTEGER, cpv TEXT, descr TEXT, unit TEXT, qty REAL, net REAL, lump INTEGER, PRIMARY KEY(adam, n)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS line_cpv ON line(cpv);
    CREATE TABLE IF NOT EXISTS done(source TEXT, key TEXT, n INTEGER, at TEXT, PRIMARY KEY(source, key)) WITHOUT ROWID;`);
  return db;
}
export const tx = (db, f) => { db.exec('BEGIN IMMEDIATE'); try { f(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } };
export const iso = d => d.toISOString().slice(0, 10);
/** Consecutive windows of `days` covering [from, to]; both ends inclusive, no overlap. */
export function windows(from, to, days) {
  const out = []; let a = new Date(from + 'T00:00:00Z'); const end = new Date(to + 'T00:00:00Z');
  while (a <= end) { const b = new Date(Math.min(+end, +a + (days - 1) * 864e5)); out.push([iso(a), iso(b)]); a = new Date(+b + 864e5); }
  return out;
}
