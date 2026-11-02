// backend/write-backend.js
// Adds a `messages` table + public POST /api/messages + protected GET /api/admin/messages.
// Patches database.js and server.js safely (idempotent — can run twice).

const fs = require('fs');
const path = require('path');

const dbFile     = path.join(__dirname, 'database.js');
const serverFile = path.join(__dirname, 'server.js');

// ---------- Patch database.js ----------
let db = fs.readFileSync(dbFile, 'utf8');

if (!db.includes('CREATE TABLE IF NOT EXISTS messages')) {
  const anchor = "console.log('[database] SQLite ready at', dbPath);";
  const table = `
// ---------- messages table (added by write-backend.js) ----------
db.exec(\`
  CREATE TABLE IF NOT EXISTS messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL DEFAULT '',
    email      TEXT NOT NULL DEFAULT '',
    message    TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
\`);

`;
  if (!db.includes(anchor)) {
    console.error('[write-backend] cannot find anchor in database.js');
    process.exit(1);
  }
  db = db.replace(anchor, table + anchor);
  fs.writeFileSync(dbFile, db, 'utf8');
  console.log('[patched] database.js — messages table added');
} else {
  console.log('[skip] database.js already has messages table');
}

// ---------- Patch server.js ----------
let sv = fs.readFileSync(serverFile, 'utf8');

// 1) Public POST /api/messages — insert a new message.
if (!sv.includes("app.post('/api/messages'")) {
  const anchor = "// ---------- Protected admin API ----------";
  const block = `
// ---------- Public: submit a contact message ----------
app.post('/api/messages', (req, res) => {
  try {
    const { name = '', email = '', message = '' } = req.body || {};
    if (!name.trim() || !email.trim() || !message.trim()) {
      return res.status(400).json({ error: 'Name, email, and message are required.' });
    }
    db.prepare('INSERT INTO messages (name, email, message) VALUES (?, ?, ?)')
      .run(String(name).slice(0, 200), String(email).slice(0, 200), String(message).slice(0, 5000));
    res.status(201).json({ success: true });
  } catch (err) {
    console.error('POST /api/messages error:', err);
    res.status(500).json({ error: 'Unable to save message.' });
  }
});

`;
  if (!sv.includes(anchor)) {
    console.error('[write-backend] cannot find anchor in server.js');
    process.exit(1);
  }
  sv = sv.replace(anchor, block + anchor);
  console.log('[patched] server.js — public POST /api/messages');
} else {
  console.log('[skip] server.js already has POST /api/messages');
}

// 2) Protected GET /api/admin/messages — list all messages.
if (!sv.includes("app.get('/api/admin/messages'")) {
  // Insert after the dashboard route block.
  const anchor = "app.put('/api/admin/portfolio',";
  const block = `
// ---------- Admin: list contact messages ----------
app.get('/api/admin/messages', (req, res) => {
  try {
    const rows = db.prepare(
      'SELECT id, name, email, message, created_at FROM messages ORDER BY id DESC'
    ).all();
    res.json({ messages: rows });
  } catch (err) {
    console.error('GET /api/admin/messages error:', err);
    res.status(500).json({ error: 'Unable to load messages.' });
  }
});

// ---------- Admin: delete a message ----------
app.delete('/api/admin/messages/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });
    const info = db.prepare('DELETE FROM messages WHERE id = ?').run(id);
    if (info.changes === 0) return res.status(404).json({ error: 'Not found.' });
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/messages error:', err);
    res.status(500).json({ error: 'Unable to delete message.' });
  }
});

`;
  if (!sv.includes(anchor)) {
    console.error('[write-backend] cannot find anchor for messages route in server.js');
    process.exit(1);
  }
  sv = sv.replace(anchor, block + anchor);
  console.log('[patched] server.js — admin GET/DELETE /api/admin/messages');
} else {
  console.log('[skip] server.js already has admin messages routes');
}

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('Done. Restart the server to apply changes.');