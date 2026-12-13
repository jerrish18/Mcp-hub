import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { StoredAppUser } from './authRouter.ts';

export function openDatabase(filename: string) {
  if (filename) fs.mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename || ':memory:');
  if (filename) fs.chmodSync(filename, 0o600);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  return db;
}

function legacyRows<T>(filename: string): T[] {
  if (!filename || !fs.existsSync(filename)) return [];
  const rows = JSON.parse(fs.readFileSync(filename, 'utf8'));
  if (!Array.isArray(rows)) throw new Error('Invalid legacy account file');
  return rows;
}

export function openAccounts(usersPath: string, revocationsPath: string) {
  const db = openDatabase(usersPath && usersPath + '.sqlite');
  try {
    db.exec(`BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE COLLATE NOCASE, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS revoked(jti TEXT PRIMARY KEY, expires INTEGER NOT NULL);`);
    if (!db.prepare('PRAGMA user_version').get()?.user_version) {
      const insert = db.prepare('INSERT INTO users VALUES (?, ?, ?)');
      for (const user of legacyRows<StoredAppUser>(usersPath)) {
        insert.run(user.id, user.email.trim().toLowerCase(), JSON.stringify(user));
      }
      for (const row of legacyRows<{ jti: string; exp: number }>(revocationsPath)) {
        if (row.exp > Date.now()) db.prepare('INSERT OR REPLACE INTO revoked VALUES (?, ?)').run(row.jti, row.exp);
      }
      db.exec('PRAGMA user_version=1');
    }
    db.exec('COMMIT');
  } catch (error) {
    db.close(); // Rolls back incomplete imports, leaving the source files untouched.
    throw error;
  }
  const byEmail = db.prepare('SELECT data FROM users WHERE email=?');
  const byId = db.prepare('SELECT data FROM users WHERE id=?');
  const insert = db.prepare('INSERT INTO users VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING');
  const revoked = db.prepare('SELECT 1 FROM revoked WHERE jti=?');
  const revoke = db.prepare('INSERT OR IGNORE INTO revoked VALUES (?, ?)');
  const decode = (value: unknown): StoredAppUser | undefined =>
    typeof value === 'string' ? JSON.parse(value) : undefined;
  return {
    byEmail: (email: string) => decode(byEmail.get(email)?.data),
    byId: (id: string) => decode(byId.get(id)?.data),
    register: (user: StoredAppUser) => Boolean(insert.run(user.id, user.email, JSON.stringify(user)).changes),
    isRevoked: (id: string) => Boolean(revoked.get(id)),
    revoke(id: string, expires: number) {
      db.prepare('DELETE FROM revoked WHERE expires < ?').run(Date.now());
      return Boolean(revoke.run(id, expires).changes);
    },
  };
}
