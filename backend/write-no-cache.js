// backend/write-no-cache.js — adds no-cache headers to HTML/JS/CSS and to /api/portfolio
const fs = require('fs');
const path = require('path');
const serverFile = path.join(__dirname, 'server.js');
let sv = fs.readFileSync(serverFile, 'utf8');

// 1) No-cache for the public API response (idempotent)
if (!sv.includes("Cache-Control', 'no-store")) {
  // Look for the existing /api/portfolio route and inject the header right before res.json
  const anchor = "app.get('/api/portfolio'";
  const idx = sv.indexOf(anchor);
  if (idx === -1) {
    console.error('[write-no-cache] /api/portfolio route not found');
    process.exit(1);
  }
  // Find the next "res.json(" after the route and insert the header just before it
  const after = sv.indexOf('res.json', idx);
  if (after === -1) {
    console.error('[write-no-cache] res.json not found in /api/portfolio');
    process.exit(1);
  }
  sv = sv.slice(0, after) + "res.set('Cache-Control', 'no-store, must-revalidate');\n    " + sv.slice(after);
  console.log('[patched] /api/portfolio sends no-store');
} else {
  console.log('[skip] /api/portfolio already sends no-store');
}

// 2) No-cache for static files (HTML/JS/CSS) by setting headers in express.static
if (!sv.includes('setHeaders')) {
  // Match: express.static(<something>)  and add options
  const re = /express\.static\s*\(\s*([^)]+?)\s*\)/;
  const m = sv.match(re);
  if (m) {
    const replacement =
      'express.static(' + m[1] + ', { setHeaders: (res) => { ' +
      "res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate'); " +
      "res.setHeader('Pragma', 'no-cache'); res.setHeader('Expires', '0'); } })";
    sv = sv.replace(re, replacement);
    console.log('[patched] express.static sends no-cache headers');
  } else {
    console.warn('[warn] express.static not found — HTML may still cache');
  }
} else {
  console.log('[skip] express.static already sets headers');
}

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('Done. Restart the server for the changes to take effect.');