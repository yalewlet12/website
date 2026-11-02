// backend/server.js
'use strict';

require('dotenv').config();

const express = require('express');
const fs = require('fs');
const multer = require('multer');

const uploadDir = path.join(__dirname, '..', 'frontend', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ storage: multer.diskStorage({
  destination: function (req, file, cb) { cb(null, uploadDir); },
  filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname); }
})});

const app = express();

app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  res.json({ url: '/uploads/' + req.file.filename });
});
app.use('/uploads', express.static(uploadDir));




const session = require('express-session');
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const db = require('./database');



app.use(express.urlencoded({ extended: false, limit: '100kb' }));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Try again later.' }
});

app.use(session({
  name: SESSION_COOKIE,
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 60 * 1000
  }
}));

// ---------- Auth guard ----------
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin === true) {
    return next();
  }
  return res.status(401).json({ error: 'Authentication required.' });
}

// ---------- LOGIN ----------
app.post('/api/admin/login', loginLimiter, async (req, res, next) => {
  try {
    const { username, password } = req.body || {};

    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const expectedHash = process.env.ADMIN_PASSWORD_HASH;
    if (!expectedHash) {
      return res.status(500).json({ error: 'Server not configured (missing password hash).' });
    }

    const [validUsername, validPassword] = await Promise.all([
      Promise.resolve(username.trim() === process.env.ADMIN_USERNAME),
      bcrypt.compare(password, expectedHash)
    ]);

    if (!validUsername || !validPassword) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.isAdmin = true;
      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        return res.json({ success: true, message: 'Login successful.' });
      });
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Public API ----------
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/portfolio', (req, res) => {
  try {
    const row = db.prepare('SELECT pub_content FROM portfolio WHERE id = 1').get();
    const content = row && row.pub_content ? JSON.parse(row.pub_content) : {};
    const projects = db.prepare(
      'SELECT * FROM projects WHERE published = 1 ORDER BY position, id'
    ).all();
    res.set('Cache-Control', 'no-store');
    res.json({ content, projects });
  } catch (err) {
    console.error('GET /api/portfolio error:', err);
    res.status(500).json({ error: 'Failed to load portfolio.' });
  }
});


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




// ---------- Protected admin API ----------
app.use('/api/admin', requireAdmin);

app.post('/api/admin/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production'
    });
    res.json({ success: true, message: 'Logged out successfully.' });
  });
});

app.get('/api/admin/dashboard', (req, res) => {
  try {
    const row = db.prepare(
      'SELECT draft_content, pub_content, updated_at FROM portfolio WHERE id = 1'
    ).get();

    const projects = db.prepare(`
      SELECT id, title, description, image, technologies,
             project_url, published, position, created_at
      FROM projects
      ORDER BY position ASC, id DESC
    `).all().map(p => ({
      ...p,
      technologies: JSON.parse(p.technologies || '[]')
    }));

    res.json({
      content: row ? JSON.parse(row.draft_content) : {},
      publishedContent: row ? JSON.parse(row.pub_content) : {},
      projects,
      updatedAt: row ? row.updated_at : null
    });
  } catch (err) {
    console.error('GET /api/admin/dashboard error:', err);
    res.status(500).json({ error: 'Unable to load dashboard data.' });
  }
});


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

app.put('/api/admin/portfolio', (req, res) => {
  try {
    const json = JSON.stringify(req.body || {});
    db.prepare(
      "UPDATE portfolio SET draft_content = ?, updated_at = datetime('now') WHERE id = 1"
    ).run(json);
    res.json({ success: true });
  } catch (err) {
    console.error('PUT /api/admin/portfolio error:', err);
    res.status(500).json({ error: 'Failed to save draft.' });
  }
});

app.post('/api/admin/portfolio/publish', (req, res) => {
  try {
    const row = db.prepare('SELECT draft_content FROM portfolio WHERE id = 1').get();
    if (!row || !row.draft_content) {
      return res.status(400).json({ error: 'No draft to publish.' });
    }
    db.prepare(
      "UPDATE portfolio SET pub_content = draft_content, updated_at = datetime('now') WHERE id = 1"
    ).run();
    res.json({ success: true });
  } catch (err) {
    console.error('POST /api/admin/portfolio/publish error:', err);
    res.status(500).json({ error: 'Failed to publish.' });
  }
});

app.post('/api/admin/projects', (req, res) => {
  try {
    const {
      title, description = '', image = '',
      technologies = [], project_url = '',
      published = 0, position = 0
    } = req.body || {};

    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'Title is required.' });
    }

    const info = db.prepare(`
      INSERT INTO projects
        (title, description, image, technologies, project_url, published, position)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      title,
      description,
      image,
      JSON.stringify(Array.isArray(technologies) ? technologies : []),
      project_url,
      published ? 1 : 0,
      Number.isFinite(+position) ? +position : 0
    );

    res.status(201).json({ success: true, id: Number(info.lastInsertRowid) });
  } catch (err) {
    console.error('POST /api/admin/projects error:', err);
    res.status(500).json({ error: 'Unable to create project.' });
  }
});

app.put('/api/admin/projects/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });

    const existing = db.prepare('SELECT id FROM projects WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Project not found.' });

    const {
      title, description = '', image = '',
      technologies = [], project_url = '',
      published = 0, position = 0
    } = req.body || {};

    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'Title is required.' });
    }

    db.prepare(`
      UPDATE projects
      SET title = ?, description = ?, image = ?, technologies = ?,
          project_url = ?, published = ?, position = ?
      WHERE id = ?
    `).run(
      title,
      description,
      image,
      JSON.stringify(Array.isArray(technologies) ? technologies : []),
      project_url,
      published ? 1 : 0,
      Number.isFinite(+position) ? +position : 0,
      id
    );

    res.json({ success: true });
  } catch (err) {
    console.error('PUT /api/admin/projects error:', err);
    res.status(500).json({ error: 'Unable to update project.' });
  }
});

app.delete('/api/admin/projects/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });

    const info = db.prepare('DELETE FROM projects WHERE id = ?').run(id);
    if (info.changes === 0) return res.status(404).json({ error: 'Project not found.' });

    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/projects error:', err);
    res.status(500).json({ error: 'Unable to delete project.' });
  }
});

// ---------- Static files & pages ----------
app.use(express.static(frontendPath, { setHeaders: (res) => { res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate'); res.setHeader('Pragma', 'no-cache'); res.setHeader('Expires', '0'); } }));

// /admin requires authentication
app.get('/admin', (req, res) => {
  if (!req.session || req.session.isAdmin !== true) {
    return res.redirect('/login.html');
  }
  const adminPath = path.join(frontendPath, 'admin.html');
  if (fs.existsSync(adminPath)) return res.sendFile(adminPath);
  res.status(404).send('Admin page not found.');
});

app.get('/login.html', (req, res) => {
  if (req.session && req.session.isAdmin === true) {
    return res.redirect('/admin');
  }
  const loginPath = path.join(frontendPath, 'login.html');
  if (fs.existsSync(loginPath)) return res.sendFile(loginPath);
  res.status(404).send('Login page not found.');
});

// ---------- Error handler ----------
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error('Server error:', err.message);
  res.status(500).json({ error: 'An internal server error occurred.' });
});

// ---------- Start ----------
const server = app.listen(PORT, () => {
  console.log(`Portfolio server running at http://localhost:${PORT}`);
  console.log(`Admin dashboard: http://localhost:${PORT}/admin`);
  console.log(`Login page:      http://localhost:${PORT}/login.html`);
});

function shutdown() {
  server.close(() => {
    try { db.close(); } finally { process.exit(0); }
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);