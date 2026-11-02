
const express = require('express');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const db = require('./database');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const frontendPath = path.join(__dirname, '..', 'frontend');

app.use(helmet());
app.use(express.json({ limit: '100kb' }));

// Serve frontend files such as index.html, CSS, JavaScript, and images.
app.use(express.static(frontendPath));

// Health check: confirms the server is running.
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Portfolio API is running!'
  });
});

// Public portfolio API: returns published content only.
app.get('/api/portfolio', (req, res, next) => {
  try {
    const portfolio = db.prepare(`
      SELECT published_content, updated_at
      FROM portfolio
      WHERE id = 1
    `).get();

    if (!portfolio) {
      return res.status(404).json({
        error: 'Portfolio content not found.'
      });
    }

    const projects = db.prepare(`
      SELECT id, title, description, image,
             technologies, project_url, position
      FROM projects
      WHERE published = 1
      ORDER BY position ASC, id DESC
    `).all();

    const content = JSON.parse(portfolio.published_content);

    res.json({
      content,
      projects: projects.map((project) => ({
        ...project,
        technologies: JSON.parse(project.technologies)
      })),
      updatedAt: portfolio.updated_at
    });
  } catch (error) {
    next(error);
  }
});

// Admin page will be available after we create admin.html.
app.get('/admin', (req, res) => {
  const adminPath = path.join(frontendPath, 'admin.html');

  if (fs.existsSync(adminPath)) {
    return res.sendFile(adminPath);
  }

  res.status(404).send(
    'The admin dashboard has not been created yet.'
  );
});


// Admin API routes
function parseTechnologies(value) {
  if (Array.isArray(value)) {
    return value.filter(item => typeof item === 'string');
  }

  if (typeof value !== 'string') {
    return [];
  }

  try {
    const parsed = JSON.parse(value);

    if (Array.isArray(parsed)) {
      return parsed.filter(item => typeof item === 'string');
    }
  } catch {
    // Use comma-separated text when the value is not JSON.
  }

  return value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

function parseProject(row) {
  return {
    ...row,
    id: Number(row.id),
    published: Number(row.published),
    position: Number(row.position),
    technologies: parseTechnologies(row.technologies)
  };
}

// Load the admin dashboard.
app.get('/api/admin/dashboard', (req, res, next) => {
  try {
    const portfolio = db.prepare(`
      SELECT draft_content, updated_at
      FROM portfolio
      WHERE id = 1
    `).get();

    if (!portfolio) {
      return res.status(404).json({
        error: 'Portfolio content not found.'
      });
    }

    const projects = db.prepare(`
      SELECT id, title, description, image, technologies,
             project_url, published, position, created_at
      FROM projects
      ORDER BY position ASC, id DESC
    `).all();

    res.json({
      content: JSON.parse(portfolio.draft_content),
      projects: projects.map(parseProject),
      updatedAt: portfolio.updated_at
    });
  } catch (error) {
    next(error);
  }
});

// Save portfolio edits as a draft.
app.put('/api/admin/portfolio', (req, res, next) => {
  try {
    const content = req.body?.content;

    if (
      !content ||
      typeof content !== 'object' ||
      Array.isArray(content)
    ) {
      return res.status(400).json({
        error: 'Valid portfolio content is required.'
      });
    }

    const result = db.prepare(`
      UPDATE portfolio
      SET draft_content = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
    `).run(JSON.stringify(content));

    if (result.changes === 0) {
      return res.status(404).json({
        error: 'Portfolio content not found.'
      });
    }

    res.json({ message: 'Draft saved successfully.' });
  } catch (error) {
    next(error);
  }
});

// Publish the saved draft.
app.post('/api/admin/portfolio/publish', (req, res, next) => {
  try {
    const result = db.prepare(`
      UPDATE portfolio
      SET published_content = draft_content,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
    `).run();

    if (result.changes === 0) {
      return res.status(404).json({
        error: 'Portfolio content not found.'
      });
    }

    res.json({ message: 'Portfolio published successfully.' });
  } catch (error) {
    next(error);
  }
});

// Create a project.
app.post('/api/admin/projects', (req, res, next) => {
  try {
    const {
      title,
      description = '',
      image = '',
      technologies = [],
      project_url = '',
      published = false,
      position = 0
    } = req.body || {};

    if (
      typeof title !== 'string' ||
      !title.trim() ||
      title.trim().length > 200
    ) {
      return res.status(400).json({
        error: 'A project title of up to 200 characters is required.'
      });
    }

    if (
      typeof description !== 'string' ||
      typeof image !== 'string' ||
      typeof project_url !== 'string'
    ) {
      return res.status(400).json({
        error: 'Invalid project fields.'
      });
    }

    const projectPosition = Number(position);

    if (!Number.isInteger(projectPosition) || projectPosition < 0) {
      return res.status(400).json({
        error: 'Project position must be a non-negative whole number.'
      });
    }

    const result = db.prepare(`
      INSERT INTO projects (
        title, description, image, technologies,
        project_url, published, position
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      title.trim(),
      description.slice(0, 10000),
      image.slice(0, 2000),
      JSON.stringify(parseTechnologies(technologies)),
      project_url.slice(0, 2000),
      published === true || published === 1 ? 1 : 0,
      projectPosition
    );

    res.status(201).json({
      message: 'Project created successfully.',
      id: Number(result.lastInsertRowid)
    });
  } catch (error) {
    next(error);
  }
});

// Update a project.
app.put('/api/admin/projects/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({
        error: 'Invalid project ID.'
      });
    }

    const {
      title,
      description = '',
      image = '',
      technologies = [],
      project_url = '',
      published = false,
      position = 0
    } = req.body || {};

    if (
      typeof title !== 'string' ||
      !title.trim() ||
      title.trim().length > 200
    ) {
      return res.status(400).json({
        error: 'A valid project title is required.'
      });
    }

    if (
      typeof description !== 'string' ||
      typeof image !== 'string' ||
      typeof project_url !== 'string'
    ) {
      return res.status(400).json({
        error: 'Invalid project fields.'
      });
    }

    const projectPosition = Number(position);

    if (!Number.isInteger(projectPosition) || projectPosition < 0) {
      return res.status(400).json({
        error: 'Project position must be a non-negative whole number.'
      });
    }

    const result = db.prepare(`
      UPDATE projects
      SET title = ?,
          description = ?,
          image = ?,
          technologies = ?,
          project_url = ?,
          published = ?,
          position = ?
      WHERE id = ?
    `).run(
      title.trim(),
      description.slice(0, 10000),
      image.slice(0, 2000),
      JSON.stringify(parseTechnologies(technologies)),
      project_url.slice(0, 2000),
      published === true || published === 1 ? 1 : 0,
      projectPosition,
      id
    );

    if (result.changes === 0) {
      return res.status(404).json({
        error: 'Project not found.'
      });
    }

    res.json({ message: 'Project updated successfully.' });
  } catch (error) {
    next(error);
  }
});

// Delete a project.
app.delete('/api/admin/projects/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({
        error: 'Invalid project ID.'
      });
    }

    const result = db.prepare(
      'DELETE FROM projects WHERE id = ?'
    ).run(id);

    if (result.changes === 0) {
      return res.status(404).json({
        error: 'Project not found.'
      });
    }

    res.json({ message: 'Project deleted successfully.' });
  } catch (error) {
    next(error);
  }
});

// Friendly API response for unknown API routes.
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Handle unexpected errors.
app.use((err, req, res, next) => {
  console.error('Server error:', err.message);

  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({
    error: 'An internal server error occurred.'
  });
});

const server = app.listen(PORT, () => {
  console.log(`Portfolio server running at http://localhost:${PORT}`);
  console.log(`Public website: http://localhost:${PORT}/`);
  console.log(`Admin page: http://localhost:${PORT}/admin`);
});

// Close resources cleanly when stopping the server.
function shutdown() {
  server.close(() => {
    db.close();
    console.log('Server and database connection closed.');
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

