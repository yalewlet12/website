const fs = require('fs');
const path = require('path');
const serverFile = path.join(__dirname, 'server.js');
let sv = fs.readFileSync(serverFile, 'utf8');

// Remove any previous multer/upload block that might be in the wrong place
sv = sv.replace(/\/\/ ---------- File Upload Setup ----------[\s\S]*?\/\/ ---------------------------------------/g, '');

// Find where express.static is set up
const staticAnchor = "app.use(express.static(path.join(__dirname, '..', 'frontend')))";
const staticAnchor2 = "app.use(express.static('frontend'))";
const staticAnchor3 = "app.use(express.static(";

let anchor = "";
if (sv.includes(staticAnchor)) anchor = staticAnchor;
else if (sv.includes(staticAnchor2)) anchor = staticAnchor2;
else if (sv.includes(staticAnchor3)) anchor = staticAnchor3;

if (!anchor) {
  console.error("Could not find express.static in server.js");
  process.exit(1);
}

// Ensure multer is required
if (!sv.includes("require('multer')")) {
  sv = sv.replace("const express = require('express');", "const express = require('express');\nconst multer = require('multer');");
}

// Setup storage
const uploadCode = `
// ---------- File Upload Setup ----------
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const dir = path.join(__dirname, '..', 'frontend', 'uploads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });
app.use('/uploads', express.static(path.join(__dirname, '..', 'frontend', 'uploads')));

// Upload route — placed BEFORE any admin auth middleware
app.post('/api/admin/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  res.json({ url: '/uploads/' + req.file.filename });
});
// ---------------------------------------
`;

// Insert upload code right before the static files are served
sv = sv.replace(anchor, uploadCode + "\n" + anchor);

// Ensure fs is required
if (!sv.includes("const fs = require('fs');") && !sv.includes("const fs = require('node:fs');")) {
  sv = "const fs = require('fs');\n" + sv;
}

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('[patched] server.js — upload route moved before auth middleware');
console.log('Done. Restart the server.');