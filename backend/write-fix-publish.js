// backend/write-fix-publish.js
// Rewrites the three portfolio routes in server.js to use the right columns:
//   GET  /api/portfolio               -> reads pub_content (what the public sees)
//   PUT  /api/admin/portfolio         -> writes draft_content
//   POST /api/admin/portfolio/publish -> copies draft_content into pub_content
const fs = require('fs');
const path = require('path');

const serverFile = path.join(__dirname, 'server.js');
let sv = fs.readFileSync(serverFile, 'utf8');

function replaceRoute(src, method, routePath, newBlock) {
  // Match: app.<method>('<routePath>', ...  up to the matching });
  const re = new RegExp(
    "app\\." + method + "\\('" + routePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'[\\s\\S]*?\\n\\}\\);",
    'm'
  );
  if (!re.test(src)) {
    console.warn('[warn] route not found, skipping: ' + method.toUpperCase() + ' ' + routePath);
    return src;
  }
  return src.replace(re, newBlock);
}

// --- public GET ---
sv = replaceRoute(sv, 'get', '/api/portfolio', `app.get('/api/portfolio', (req, res) => {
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
});`);

// --- admin PUT (save draft) ---
sv = replaceRoute(sv, 'put', '/api/admin/portfolio', `app.put('/api/admin/portfolio', (req, res) => {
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
});`);

// --- admin publish ---
sv = replaceRoute(sv, 'post', '/api/admin/portfolio/publish', `app.post('/api/admin/portfolio/publish', (req, res) => {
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
});`);

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('[patched] server.js portfolio routes fixed');
console.log('Now: stop the server (Ctrl+C), start it again, hard-refresh the public page.');