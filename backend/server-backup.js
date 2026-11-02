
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
