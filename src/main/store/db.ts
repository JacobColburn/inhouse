import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'

/**
 * Single local SQLite file. Migrations are numbered SQL strings gated by
 * PRAGMA user_version. The economy tables (inventory/placements/wallet)
 * are reserved by the design but not created until they're needed.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE agents (
    id TEXT PRIMARY KEY,
    project_dir TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    persona TEXT,
    room_slot INTEGER NOT NULL DEFAULT -1,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL
  );
  CREATE TABLE sessions (
    session_id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL REFERENCES agents(id),
    model TEXT,
    started_at INTEGER NOT NULL,
    last_event_at INTEGER NOT NULL,
    narrated INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE journal_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT NOT NULL REFERENCES agents(id),
    session_id TEXT,
    ts INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL
  );
  CREATE TABLE board_pins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT,
    kind TEXT NOT NULL,
    text TEXT NOT NULL,
    ts INTEGER NOT NULL
  );
  CREATE TABLE room_traces (
    agent_id TEXT PRIMARY KEY REFERENCES agents(id),
    files_read INTEGER NOT NULL DEFAULT 0,
    files_written INTEGER NOT NULL DEFAULT 0,
    commands_run INTEGER NOT NULL DEFAULT 0,
    errors INTEGER NOT NULL DEFAULT 0,
    active_ms INTEGER NOT NULL DEFAULT 0,
    days_active INTEGER NOT NULL DEFAULT 0,
    last_active_day TEXT NOT NULL DEFAULT ''
  );
  `,
  `
  CREATE TABLE mail (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts INTEGER NOT NULL,
    from_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0
  );
  `,
  `
  CREATE TABLE keepsakes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT NOT NULL REFERENCES agents(id),
    kind TEXT NOT NULL,
    ts INTEGER NOT NULL,
    note TEXT NOT NULL,
    mentioned INTEGER NOT NULL DEFAULT 0,
    UNIQUE (agent_id, kind)
  );
  `,
  `
  CREATE TABLE homes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    design TEXT NOT NULL DEFAULT 'home',
    street_slot INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  ALTER TABLE agents ADD COLUMN home_id INTEGER;
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  INSERT INTO homes (name, design, street_slot, created_at)
    VALUES ('The First House', 'home', 0, 0);
  UPDATE agents SET home_id = (SELECT id FROM homes LIMIT 1) WHERE room_slot >= 0;
  `,
  `
  ALTER TABLE agents ADD COLUMN accessory TEXT;
  `
]

let db: Database.Database | null = null

export function getDb(): Database.Database {
  if (db) return db
  const path = join(app.getPath('userData'), 'termispoof.db')
  db = new Database(path)
  db.pragma('journal_mode = WAL')
  const version = db.pragma('user_version', { simple: true }) as number
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.exec(MIGRATIONS[v])
    db.pragma(`user_version = ${v + 1}`)
  }
  return db
}

export function closeDb(): void {
  db?.close()
  db = null
}
