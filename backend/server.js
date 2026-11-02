
require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const session = require('express-session');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const dbFile = path.join(__dirname, 'data', 'portfolio.db');
const db = new DatabaseSync(dbFile);

// --- Upload Setup ---
const uploadDir = path.join(__dirname, '..', 'frontend', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ storage: multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
})});

// --- Middleware ---
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(session({
  secret: 'my-super-secret-key-12345',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.use('/uploads', express.static(uploadDir));

// --- Database Setup ---
db.exec(`
  CREATE TABLE IF NOT EXISTS portfolio (
    id INTEGER PRIMARY KEY,
    draft_content TEXT DEFAULT '{}',
    pub_content TEXT DEFAULT '{}',
    updated_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    image TEXT,
    technologies TEXT,
    project_url TEXT,
    position INTEGER DEFAULT 0,
    published INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );
  INSERT OR IGNORE INTO portfolio (id, draft_content, pub_content) VALUES (1, '{}', '{}');
`);

// --- Auth Middleware ---
const requireAuth = (req, res, next) => {
  if (req.session && req.session.isAdmin) return next();
  res.status(401).json({ error: 'Authentication required.' });
};

// --- Public Routes ---
app.get('/api/portfolio', (req, res) => {
  try {
    const row = db.prepare('SELECT pub_content FROM portfolio WHERE id=1').get();
    const content = row && row.pub_content ? JSON.parse(row.pub_content) : {};
    const projects = db.prepare('SELECT * FROM projects WHERE published=1 ORDER BY position, id').all();
    res.set('Cache-Control', 'no-store, must-revalidate');
    res.json({ content, projects });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  res.json({ url: '/uploads/' + req.file.filename });
});

app.post('/api/messages', (req, res) => {
  const { name, email, message } = req.body;
  if (!name || !email || !message) return res.status(400).json({ error: 'Missing fields.' });
  db.prepare('INSERT INTO messages (name, email, message) VALUES (?, ?, ?)').run(name, email, message);
  res.json({ success: true });
});

// --- Auth Routes ---
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (username === (process.env.ADMIN_USER || 'admin') && password === (process.env.ADMIN_PASS || 'admin123')) {
    req.session.isAdmin = true;
    return res.json({ success: true });
  }
  res.status(401).json({ error: 'Invalid credentials.' });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// --- Protected Admin Routes ---
app.get('/api/admin/dashboard', requireAuth, (req, res) => {
  const row = db.prepare('SELECT draft_content FROM portfolio WHERE id=1').get();
  const projects = db.prepare('SELECT * FROM projects ORDER BY position, id').all();
  const content = row && row.draft_content ? JSON.parse(row.draft_content) : {};
  res.json({ content, projects });
});

app.put('/api/admin/portfolio', requireAuth, (req, res) => {
  db.prepare("UPDATE portfolio SET draft_content=?, updated_at=datetime('now') WHERE id=1").run(JSON.stringify(req.body));
  res.json({ success: true });
});

app.post('/api/admin/portfolio/publish', requireAuth, (req, res) => {
  const row = db.prepare('SELECT draft_content FROM portfolio WHERE id=1').get();
  if (!row || !row.draft_content) return res.status(400).json({ error: 'No draft.' });
  db.prepare("UPDATE portfolio SET pub_content=draft_content, updated_at=datetime('now') WHERE id=1").run();
  res.json({ success: true });
});

app.get('/api/admin/messages', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM messages ORDER BY id DESC').all();
  res.json({ messages: rows });
});

app.delete('/api/admin/messages/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM messages WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

// Project Routes
app.post('/api/admin/projects', requireAuth, (req, res) => {
  const { title, description, image, technologies, project_url, position, published } = req.body;
  const info = db.prepare(`INSERT INTO projects (title, description, image, technologies, project_url, position, published) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(title, description, image, JSON.stringify(technologies), project_url, position, published ? 1 : 0);
  res.json({ success: true, id: info.lastInsertRowid });
});

app.put('/api/admin/projects/:id', requireAuth, (req, res) => {
  const { title, description, image, technologies, project_url, position, published } = req.body;
  db.prepare(`UPDATE projects SET title=?, description=?, image=?, technologies=?, project_url=?, position=?, published=? WHERE id=?`).run(title, description, image, JSON.stringify(technologies), project_url, position, published ? 1 : 0, req.params.id);
  res.json({ success: true });
});

app.delete('/api/admin/projects/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM projects WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

// --- Start Server ---
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Portfolio server running at http://localhost:${PORT}`);
  console.log(`Admin dashboard: http://localhost:${PORT}/admin`);
  console.log(`Login page:      http://localhost:${PORT}/login.html`);
});