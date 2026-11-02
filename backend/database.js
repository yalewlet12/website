// backend/database.js
// Node.js built-in SQLite (node:sqlite).
// - Creates tables if missing.
// - Adapts to existing schemas without deleting data.
// - Safely satisfies NOT NULL constraints using real column names.

'use strict';

const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'portfolio.db');
const db = new DatabaseSync(dbPath);

// ---------- Create tables if missing ----------
db.exec(`
  CREATE TABLE IF NOT EXISTS portfolio (
    id             INTEGER PRIMARY KEY CHECK (id = 1),
    draft_content  TEXT NOT NULL DEFAULT '{}',
    pub_content    TEXT NOT NULL DEFAULT '{}',
    updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS projects (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    title        TEXT NOT NULL,
    description  TEXT NOT NULL DEFAULT '',
    image        TEXT NOT NULL DEFAULT '',
    technologies TEXT NOT NULL DEFAULT '[]',
    project_url  TEXT NOT NULL DEFAULT '',
    published    INTEGER NOT NULL DEFAULT 0,
    position     INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// ---------- Helpers ----------
const columns = (table) => db.prepare(`PRAGMA table_info(${table})`).all();

function ensureColumn(table, name, definition) {
  const names = columns(table).map(c => c.name);
  if (!names.includes(name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
    console.log(`[database] added column ${table}.${name}`);
  }
}

// ---------- Portfolio: ensure app-expected columns exist ----------
ensureColumn('portfolio', 'draft_content', "TEXT NOT NULL DEFAULT '{}'");
ensureColumn('portfolio', 'pub_content',   "TEXT NOT NULL DEFAULT '{}'");
ensureColumn('portfolio', 'updated_at',    "TEXT NOT NULL DEFAULT ''");

// ---------- Projects: ensure app-expected columns exist ----------
ensureColumn('projects', 'description',  "TEXT NOT NULL DEFAULT ''");
ensureColumn('projects', 'image',        "TEXT NOT NULL DEFAULT ''");
ensureColumn('projects', 'technologies', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('projects', 'project_url',  "TEXT NOT NULL DEFAULT ''");
ensureColumn('projects', 'published',    'INTEGER NOT NULL DEFAULT 0');
ensureColumn('projects', 'position',     'INTEGER NOT NULL DEFAULT 0');
ensureColumn('projects', 'created_at',   "TEXT NOT NULL DEFAULT ''");

// ---------- Ensure singleton portfolio row exists ----------
// We dynamically build an INSERT that fills EVERY NOT NULL column (no default)
// with a sensible value, using the ACTUAL column names from the live schema.

function defaultValueFor(colName) {
  const n = colName.toLowerCase();
  if (n.includes('content'))                    return "{}";
  if (n.includes('published'))                  return "{}";
  if (n.includes('created') || n.endsWith('_at') || n.includes('date')) return new Date().toISOString();
  if (n.includes('count') || n.includes('_id') || n === 'id')           return 0;
  return "";
}

function ensurePortfolioSingleton() {
  const existing = db.prepare('SELECT id FROM portfolio WHERE id = 1').get();
  if (existing) return;   // already there → don't touch it

  const cols = columns('portfolio');

  const insertCols = [];
  const insertPlaceholders = [];
  const insertValues = [];

  for (const c of cols) {
    // skip PK if it's autoincrement (but id=1 is our target, so include it explicitly)
    if (c.name === 'id') {
      insertCols.push('id');
      insertPlaceholders.push('?');
      insertValues.push(1);
      continue;
    }

    const hasDefault = c.dflt_value !== null && c.dflt_value !== undefined;
    const requiresValue = c.notnull === 1 && !hasDefault;

    if (requiresValue) {
      insertCols.push(c.name);
      insertPlaceholders.push('?');
      insertValues.push(defaultValueFor(c.name));
    }
  }

  const sql = `INSERT INTO portfolio (${insertCols.join(', ')}) VALUES (${insertPlaceholders.join(', ')})`;
  db.prepare(sql).run(...insertValues);
  console.log('[database] inserted portfolio singleton with columns:', insertCols.join(', '));
}

ensurePortfolioSingleton();

// ---------- Sync triggers: keep pub_content and published_content consistent ----------
const portfolioNames = columns('portfolio').map(c => c.name);
const hasPublishedContent = portfolioNames.includes('published_content');
const hasPubContent       = portfolioNames.includes('pub_content');

if (hasPublishedContent && hasPubContent) {
  // When we write pub_content, mirror into published_content, and vice versa.
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS sync_pub_from_published
    AFTER UPDATE OF published_content ON portfolio
    BEGIN
      UPDATE portfolio SET pub_content = NEW.published_content WHERE id = NEW.id;
    END;

    CREATE TRIGGER IF NOT EXISTS sync_published_from_pub
    AFTER UPDATE OF pub_content ON portfolio
    BEGIN
      UPDATE portfolio SET published_content = NEW.pub_content WHERE id = NEW.id;
    END;
  `);
}


// ---------- messages table (added by write-backend.js) ----------
db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL DEFAULT '',
    email      TEXT NOT NULL DEFAULT '',
    message    TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

console.log('[database] SQLite ready at', dbPath);

module.exports = db;