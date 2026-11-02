const fs = require('fs');
const path = require('path');
const serverFile = path.join(__dirname, 'server.js');
let sv = fs.readFileSync(serverFile, 'utf8');

// 1. Remove ALL previous upload-related code blocks
sv = sv.replace(/\/\/ ---------- File Upload Setup[\s\S]*?\/\/ ---------------------------------------/g, '');
sv = sv.replace(/const uploadDir = path\.join\([\s\S]*?\}\)\);/g, '');
sv = sv.replace(/app\.post\('\/api\/upload',[\s\S]*?\}\);/g, '');
sv = sv.replace(/app\.use\('\/uploads', express\.static[\s\S]*?\);/g, '');

// 2. Ensure only one multer import exists
if (!sv.includes("require('multer')")) {
  sv = sv.replace("const express = require('express');", "const express = require('express');\nconst multer = require('multer');");
}

// 3. Insert exactly one clean setup right after `const app = express();`
const cleanSetup = `
const app = express();

// --- Clean Upload Setup ---
const fs = require('fs');
const uploadDir = path.join(__dirname, '..', 'frontend', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, uploadDir); },
  filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname); }
});
const upload = multer({ storage: storage });

app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  res.json({ url: '/uploads/' + req.file.filename });
});
app.use('/uploads', express.static(uploadDir));
// --------------------------
`;

// Replace the single `const app = express();` with our clean setup
sv = sv.replace("const app = express();", cleanSetup);

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('SUCCESS: server.js cleaned and patched with exactly one upload route.');