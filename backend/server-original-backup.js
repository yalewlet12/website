
require('dotenv').config();

const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = process.env.PORT || 5000;

// --- Environment Validation ---
if (!process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET is missing from .env');
}

if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD_HASH) {
  throw new Error('ADMIN_USERNAME and ADMIN_PASSWORD_HASH are required in .env');
}

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// --- Database Setup ---
const dataDir = path.join(__dirname, 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new DatabaseSync(path.join(dataDir, 'portfolio.db'));

// --- Upload Setup ---
const uploadDir = path.join(__dirname, '..', 'frontend', 'uploads');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const extension = path.extname(file.originalname).toLowerCase();
      const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extension}`;
      cb(null, filename);
    }
  }),
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

    if (!allowed.includes(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WEBP and GIF images are allowed.'));
    }

    cb(null, true);
  }
});

// --- Middleware ---
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000
  }
}));

app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.use('/uploads', express.static(uploadDir));

// --- Database Tables ---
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

  INSERT OR IGNORE INTO portfolio
  (id, draft_content, pub_content)
  VALUES (1, '{}', '{}');
`);

// --- Admin Page ---
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'admin.html'));
});

// --- Authentication Middleware ---
function requireAuth(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }

  res.status(401).json({
    error: 'Authentication required.'
  });
}

// --- Public Portfolio ---
app.get('/api/portfolio', (req, res) => {
  try {
    const row = db.prepare(
      'SELECT pub_content FROM portfolio WHERE id=1'
    ).get();

    const content = row?.pub_content
      ? JSON.parse(row.pub_content)
      : {};

    const projects = db.prepare(
      'SELECT * FROM projects WHERE published=1 ORDER BY position, id'
    ).all();

    res.set('Cache-Control', 'no-store, must-revalidate');
    res.json({ content, projects });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load portfolio.' });
  }
});

// --- Protected Image Upload ---
app.post('/api/upload', requireAuth, upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image uploaded.' });
  }

  res.json({
    url: '/uploads/' + req.file.filename
  });
});

// --- Contact Messages ---
app.post('/api/messages', (req, res) => {
  try {
    const { name, email, message } = req.body;

    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof message !== 'string' ||
      !name.trim() ||
      !email.trim() ||
      !message.trim() ||
      name.length > 100 ||
      email.length > 254 ||
      message.length > 5000
    ) {
      return res.status(400).json({ error: 'Please enter valid contact details.' });
    }

    db.prepare(
      'INSERT INTO messages (name, email, message) VALUES (?, ?, ?)'
    ).run(name.trim(), email.trim(), message.trim());

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save message.' });
  }
});

// --- Admin Login Using Bcrypt ---
app.post('/api/login', async (req, res, next) => {
  try {
    const { username, password } = req.body;

    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      username !== process.env.ADMIN_USERNAME
    ) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const validPassword = await bcrypt.compare(
      password,
      process.env.ADMIN_PASSWORD_HASH
    );

    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    req.session.regenerate((err) => {
      if (err) return next(err);

      req.session.isAdmin = true;

      req.session.save((saveError) => {
        if (saveError) return next(saveError);

        res.json({ success: true });
      });
    });
  } catch (err) {
    next(err);
  }
});

// --- Logout ---
app.post('/api/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);

    res.clearCookie('connect.sid');
    res.json({ success: true });
  });
});

// --- Admin Dashboard ---
app.get('/api/admin/dashboard', requireAuth, (req, res) => {
  try {
    const row = db.prepare(
      'SELECT draft_content FROM portfolio WHERE id=1'
    ).get();

    const projects = db.prepare(
      'SELECT * FROM projects ORDER BY position, id'
    ).all();

    const content = row?.draft_content
      ? JSON.parse(row.draft_content)
      : {};

    res.json({ content, projects });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load dashboard.' });
  }
});

// --- Save Portfolio Draft ---
app.put('/api/admin/portfolio', requireAuth, (req, res) => {
  try {
    db.prepare(
      "UPDATE portfolio SET draft_content=?, updated_at=datetime('now') WHERE id=1"
    ).run(JSON.stringify(req.body));

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save portfolio.' });
  }
});

// --- Publish Portfolio ---
app.post('/api/admin/portfolio/publish', requireAuth, (req, res) => {
  try {
    const row = db.prepare(
      'SELECT draft_content FROM portfolio WHERE id=1'
    ).get();

    if (!row || !row.draft_content) {
      return res.status(400).json({ error: 'No draft available.' });
    }

    db.prepare(
      "UPDATE portfolio SET pub_content=draft_content, updated_at=datetime('now') WHERE id=1"
    ).run();

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not publish portfolio.' });
  }
});

// --- View Messages ---
app.get('/api/admin/messages', requireAuth, (req, res) => {
  const messages = db.prepare(
    'SELECT * FROM messages ORDER BY id DESC'
  ).all();

  res.json({ messages });
});

// --- Delete Message ---
app.delete('/api/admin/messages/:id', requireAuth, (req, res) => {
  db.prepare(
    'DELETE FROM messages WHERE id=?'
  ).run(req.params.id);

  res.json({ success: true });
});

// --- Add Project ---
app.post('/api/admin/projects', requireAuth, (req, res) => {
  try {
    const {
      title,
      description,
      image,
      technologies,
      project_url,
      position,
      published
    } = req.body;

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Project title is required.' });
    }

    const result = db.prepare(`
      INSERT INTO projects
      (title, description, image, technologies, project_url, position, published)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      title.trim(),
      description || '',
      image || '',
      JSON.stringify(technologies || []),
      project_url || '',
      Number(position) || 0,
      published ? 1 : 0
    );

    res.json({
      success: true,
      id: result.lastInsertRowid
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not add project.' });
  }
});

// --- Update Project ---
app.put('/api/admin/projects/:id', requireAuth, (req, res) => {
  try {
    const {
      title,
      description,
      image,
      technologies,
      project_url,
      position,
      published
    } = req.body;

    db.prepare(`
      UPDATE projects
      SET title=?, description=?, image=?, technologies=?,
          project_url=?, position=?, published=?
      WHERE id=?
    `).run(
      title,
      description || '',
      image || '',
      JSON.stringify(technologies || []),
      project_url || '',
      Number(position) || 0,
      published ? 1 : 0,
      req.params.id
    );

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update project.' });
  }
});

// --- Delete Project ---
app.delete('/api/admin/projects/:id', requireAuth, (req, res) => {
  db.prepare(
    'DELETE FROM projects WHERE id=?'
  ).run(req.params.id);

  res.json({ success: true });
});

// --- Error Handler ---
app.use((err, req, res, next) => {
  console.error(err);

  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }

  res.status(500).json({
    error: err.message || 'Internal server error.'
  });
});

// --- Start Server ---
app.listen(PORT, () => {
  console.log(`Portfolio server running at http://localhost:${PORT}`);
  console.log(`Admin dashboard: http://localhost:${PORT}/admin`);
  console.log(`Login page: http://localhost:${PORT}/login.html`);
});
