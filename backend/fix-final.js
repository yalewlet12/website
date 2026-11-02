const fs = require('fs');
const path = require('path');
const serverFile = path.join(__dirname, 'server.js');
let sv = fs.readFileSync(serverFile, 'utf8');

// 1. Remove all duplicates and broken lines from previous attempts
sv = sv.replace(/const fs = require\('fs'\);\n/g, '');
sv = sv.replace(/const multer = require\('multer'\);\n/g, '');
sv = sv.replace(/\/\/ --- Clean Upload Setup ---[\s\S]*?\/\/ --------------------------/g, '');
sv = sv.replace(/\/\/ ---------- File Upload Setup[\s\S]*?\/\/ ---------------------------------------/g, '');

// 2. Put exactly one require at the top
sv = sv.replace("const express = require('express');", "const express = require('express');\nconst fs = require('fs');\nconst multer = require('multer');");

// 3. Setup multer exactly once, right before `const app = express();`
const cleanSetup = `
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
`;

// 4. Replace `const app = express();` with the clean setup
sv = sv.replace("const app = express();", cleanSetup);

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('FIXED: server.js is now completely clean.');