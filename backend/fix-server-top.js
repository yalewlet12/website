const fs = require('fs');
const path = require('path');
const serverFile = path.join(__dirname, 'server.js');
let sv = fs.readFileSync(serverFile, 'utf8');

// 1. Remove the broken upload block we inserted previously
sv = sv.replace(/\/\/ --- Clean Upload Setup ---[\s\S]*?\/\/ --------------------------/g, '');
sv = sv.replace(/const fs = require\('fs'\);\nconst uploadDir = path\.join\([\s\S]*?app\.use\('\/uploads', express\.static\(uploadDir\)\);/g, '');

// 2. Make sure we only have ONE `const app = express();`
if (!sv.includes('const app = express();')) {
  // If it's missing entirely, insert it right after the multer import
  sv = sv.replace("const multer = require('multer');", "const multer = require('multer');\nconst app = express();");
} else if ((sv.match(/const app = express\(\);/g) || []).length > 1) {
  // If it's duplicated, remove extra ones
  let first = true;
  sv = sv.replace(/const app = express\(\);/g, () => {
    if (first) { first = false; return 'const app = express();'; }
    return '// duplicate removed';
  });
}

// 3. Insert the clean upload setup right AFTER const app = express();
const uploadSetup = `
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

sv = sv.replace("const app = express();", "const app = express();\n" + uploadSetup);

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('FIXED: server.js now has exactly one app definition and one upload route.');