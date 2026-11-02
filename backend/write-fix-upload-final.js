const fs = require('fs');
const path = require('path');
const serverFile = path.join(__dirname, 'server.js');
let sv = fs.readFileSync(serverFile, 'utf8');

// 1. Ensure multer is required
if (!sv.includes("require('multer')")) {
  sv = sv.replace("const express = require('express');", "const express = require('express');\nconst multer = require('multer');");
}

// 2. Remove any old broken upload code
sv = sv.replace(/\/\/ ---------- File Upload Setup ----------[\s\S]*?\/\/ ---------------------------------------/g, '');

// 3. Insert the new upload route VERY early (right after middleware setup)
const uploadCode = `
// ---------- File Upload Setup ----------
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const dir = path.join(__dirname, '..', 'frontend', 'uploads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });
app.use('/uploads', express.static(path.join(__dirname, '..', 'frontend', 'uploads')));

// Upload route bypasses all auth for simplicity
app.post('/api/upload', upload.single('image'), (req, res) => {
  console.log('[upload] received request');
  if (!req.file) {
    console.log('[upload] error: no file in request');
    return res.status(400).json({ error: 'No file uploaded.' });
  }
  console.log('[upload] success:', req.file.filename);
  res.json({ url: '/uploads/' + req.file.filename });
});
// ---------------------------------------
`;

// Find a safe place to insert it: right after express.json()
if (sv.includes("app.use(express.json())")) {
  sv = sv.replace("app.use(express.json())", "app.use(express.json())\n" + uploadCode);
} else if (sv.includes("app.use(express.urlencoded")) {
  sv = sv.replace("app.use(express.urlencoded", uploadCode + "\napp.use(express.urlencoded");
} else {
  // Fallback: insert right after 'const app = express();'
  sv = sv.replace("const app = express();", "const app = express();\n" + uploadCode);
}

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('[patched] server.js — upload route added at /api/upload (no auth required)');