require('dotenv').config();

const express = require('express');
const path = require('path');
const multer = require('multer');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const supabase = require('./supabase');

const app = express();
const PORT = process.env.PORT || 5000;
const BUCKET = 'portfolio-uploads';

if (!process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET is missing.');
}

if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD_HASH) {
  throw new Error('Admin credentials are missing.');
}

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// IMAGE UPLOAD
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif'
    ];

    if (!allowed.includes(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WEBP and GIF images are allowed.'));
    }

    cb(null, true);
  }
});

// MIDDLEWARE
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

// AUTHENTICATION
function requireAuth(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }

  res.status(401).json({ error: 'Authentication required.' });
}

// ADMIN PAGE
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'admin.html'));
});

// PUBLIC PORTFOLIO
app.get('/api/portfolio', async (req, res) => {
  try {
    const { data: portfolio, error } = await supabase
      .from('portfolio')
      .select('pub_content')
      .eq('id', 1)
      .single();

    if (error) throw error;

    const { data: projects, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('published', true)
      .order('position')
      .order('id');

    if (projectError) throw projectError;

    res.set('Cache-Control', 'no-store, must-revalidate');

    res.json({
      content: portfolio?.pub_content || {},
      projects: projects || []
    });
  } catch (err) {
    console.error('Portfolio error:', err.message);
    res.status(500).json({ error: 'Could not load portfolio.' });
  }
});

// IMAGE UPLOAD TO SUPABASE STORAGE
app.post('/api/upload', requireAuth, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image uploaded.' });
    }

    const extension = path.extname(req.file.originalname).toLowerCase();
    const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extension}`;

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(filename, req.file.buffer, {
        contentType: req.file.mimetype,
        cacheControl: '3600',
        upsert: false
      });

    if (error) throw error;

    const { data } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(filename);

    res.json({ url: data.publicUrl });
  } catch (err) {
    console.error('Upload error:', err.message);
    res.status(500).json({ error: 'Could not upload image.' });
  }
});

// CONTACT MESSAGES
app.post('/api/messages', async (req, res) => {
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
      return res.status(400).json({
        error: 'Please enter valid contact details.'
      });
    }

    const { error } = await supabase
      .from('messages')
      .insert({
        name: name.trim(),
        email: email.trim(),
        message: message.trim()
      });

    if (error) throw error;

    res.json({ success: true });
  } catch (err) {
    console.error('Message error:', err.message);
    res.status(500).json({ error: 'Could not save message.' });
  }
});

// ADMIN LOGIN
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

    req.session.regenerate(err => {
      if (err) return next(err);

      req.session.isAdmin = true;

      req.session.save(saveError => {
        if (saveError) return next(saveError);
        res.json({ success: true });
      });
    });
  } catch (err) {
    next(err);
  }
});

// ADMIN LOGOUT
app.post('/api/logout', (req, res, next) => {
  req.session.destroy(err => {
    if (err) return next(err);

    res.clearCookie('connect.sid');
    res.json({ success: true });
  });
});

// ADMIN DASHBOARD
app.get('/api/admin/dashboard', requireAuth, async (req, res) => {
  try {
    const { data: portfolio, error } = await supabase
      .from('portfolio')
      .select('draft_content')
      .eq('id', 1)
      .single();

    if (error) throw error;

    const { data: projects, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .order('position')
      .order('id');

    if (projectError) throw projectError;

    res.json({
      content: portfolio?.draft_content || {},
      projects: projects || []
    });
  } catch (err) {
    console.error('Dashboard error:', err.message);
    res.status(500).json({ error: 'Could not load dashboard.' });
  }
});

// SAVE PORTFOLIO DRAFT
app.put('/api/admin/portfolio', requireAuth, async (req, res) => {
  try {
    const { error } = await supabase
      .from('portfolio')
      .update({
        draft_content: req.body,
        updated_at: new Date().toISOString()
      })
      .eq('id', 1);

    if (error) throw error;

    res.json({ success: true });
  } catch (err) {
    console.error('Save error:', err.message);
    res.status(500).json({ error: 'Could not save portfolio.' });
  }
});

// PUBLISH PORTFOLIO
app.post('/api/admin/portfolio/publish', requireAuth, async (req, res) => {
  try {
    const { data: portfolio, error: readError } = await supabase
      .from('portfolio')
      .select('draft_content')
      .eq('id', 1)
      .single();

    if (readError) throw readError;

    if (!portfolio) {
      return res.status(400).json({ error: 'No draft available.' });
    }

    const { error } = await supabase
      .from('portfolio')
      .update({
        pub_content: portfolio.draft_content,
        updated_at: new Date().toISOString()
      })
      .eq('id', 1);

    if (error) throw error;

    res.json({ success: true });
  } catch (err) {
    console.error('Publish error:', err.message);
    res.status(500).json({ error: 'Could not publish portfolio.' });
  }
});

// VIEW CONTACT MESSAGES
app.get('/api/admin/messages', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .order('id', { ascending: false });

    if (error) throw error;

    res.json({ messages: data || [] });
  } catch (err) {
    console.error('Messages error:', err.message);
    res.status(500).json({ error: 'Could not load messages.' });
  }
});

// DELETE CONTACT MESSAGE
app.delete('/api/admin/messages/:id', requireAuth, async (req, res) => {
  try {
    const { error } = await supabase
      .from('messages')
      .delete()
      .eq('id', req.params.id);

    if (error) throw error;

    res.json({ success: true });
  } catch (err) {
    console.error('Delete message error:', err.message);
    res.status(500).json({ error: 'Could not delete message.' });
  }
});

// ADD PROJECT
app.post('/api/admin/projects', requireAuth, async (req, res) => {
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

    const { data, error } = await supabase
      .from('projects')
      .insert({
        title: title.trim(),
        description: description || '',
        image: image || '',
        technologies: Array.isArray(technologies) ? technologies : [],
        project_url: project_url || '',
        position: Number(position) || 0,
        published: Boolean(published)
      })
      .select('id')
      .single();

    if (error) throw error;

    res.json({ success: true, id: data.id });
  } catch (err) {
    console.error('Add project error:', err.message);
    res.status(500).json({ error: 'Could not add project.' });
  }
});

// UPDATE PROJECT
app.put('/api/admin/projects/:id', requireAuth, async (req, res) => {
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

    const { error } = await supabase
      .from('projects')
      .update({
        title: title.trim(),
        description: description || '',
        image: image || '',
        technologies: Array.isArray(technologies) ? technologies : [],
        project_url: project_url || '',
        position: Number(position) || 0,
        published: Boolean(published)
      })
      .eq('id', req.params.id);

    if (error) throw error;

    res.json({ success: true });
  } catch (err) {
    console.error('Update project error:', err.message);
    res.status(500).json({ error: 'Could not update project.' });
  }
});

// DELETE PROJECT
app.delete('/api/admin/projects/:id', requireAuth, async (req, res) => {
  try {
    const { error } = await supabase
      .from('projects')
      .delete()
      .eq('id', req.params.id);

    if (error) throw error;

    res.json({ success: true });
  } catch (err) {
    console.error('Delete project error:', err.message);
    res.status(500).json({ error: 'Could not delete project.' });
  }
});

// ERROR HANDLER
app.use((err, req, res, next) => {
  console.error(err.message || err);

  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }

  res.status(500).json({
    error: err.message || 'Internal server error.'
  });
});

// START SERVER
app.listen(PORT, () => {
  console.log(`Supabase portfolio server running on port ${PORT}`);
});