const fs = require('fs');
const path = require('path');
const serverFile = path.join(__dirname, 'server.js');
let sv = fs.readFileSync(serverFile, 'utf8');

// 1. Ensure multer is imported
if (!sv.includes("require('multer')")) {
  sv = sv.replace("const express = require('express');", "const express = require('express');\nconst multer = require('multer');");
}

// 2. Setup multer config
const setupCode = `
const uploadDir = path.join(__dirname, '..', 'frontend', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ storage: multer.diskStorage({
  destination: function (req, file, cb) { cb(null, uploadDir); },
  filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname); }
})});
`;

// Insert the multer setup right before the app is defined
sv = sv.replace("const app = express();", setupCode + "\nconst app = express();");

// 3. Add the route right after app is defined
const routeCode = `
app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  res.json({ url: '/uploads/' + req.file.filename });
});
`;
sv = sv.replace("const app = express();", "const app = express();\n" + routeCode);

// 4. Serve the uploads folder
if (!sv.includes("app.use('/uploads'")) {
  sv = sv.replace("app.use(express.static(", "app.use('/uploads', express.static(path.join(__dirname, '..', 'frontend', 'uploads')));\napp.use(express.static(");
}

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('SUCCESS: Upload route added correctly.');