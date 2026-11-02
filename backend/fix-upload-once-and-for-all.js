const fs = require('fs');
const path = require('path');

// ==========================================
// 1. PATCH SERVER.JS (Fix Backend Route)
// ==========================================
const serverFile = path.join(__dirname, 'server.js');
let sv = fs.readFileSync(serverFile, 'utf8');

// Remove any old, broken upload code
sv = sv.replace(/\/\/ ---------- File Upload Setup ----------[\s\S]*?\/\/ ---------------------------------------/g, '');

// Ensure multer and fs are required
if (!sv.includes("require('multer')")) {
  sv = sv.replace("const express = require('express');", "const express = require('express');\nconst multer = require('multer');\nconst fs = require('fs');");
}

// Add the bulletproof public upload route
const uploadCode = `
// ---------- File Upload Setup (PUBLIC) ----------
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

app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  res.json({ url: '/uploads/' + req.file.filename });
});
// ---------------------------------------
`;

// Insert right after express.json()
if (sv.includes("app.use(express.json())")) {
  sv = sv.replace("app.use(express.json())", "app.use(express.json())\n" + uploadCode);
} else {
  // Fallback if express.json() isn't found
  sv = sv.replace("const app = express();", "const app = express();\napp.use(express.json());\n" + uploadCode);
}

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('[1/2] Patched server.js — public upload route added at /api/upload');

// ==========================================
// 2. PATCH ADMIN.JS (Fix Frontend)
// ==========================================
const adminJsFile = path.join(__dirname, '..', 'frontend', 'admin.js');
let js = fs.readFileSync(adminJsFile, 'utf8');

// Remove old upload logic
js = js.replace(/\/\/ --- Image Upload Logic ---[\s\S]*?\/\/ ---------------------------------------/g, '');

const newLogic = `
  // --- Image Upload Logic ---
  const avatarUpload = document.getElementById("avatar-upload");
  const uploadStatus = document.getElementById("upload-status");
  
  if (avatarUpload) {
    avatarUpload.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      uploadStatus.textContent = "Uploading...";
      uploadStatus.style.color = "#38bdf8";

      const formData = new FormData();
      formData.append("image", file);

      try {
        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData
        });
        
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || "Server returned " + res.status);
        }
        
        const data = await res.json();
        let currentJson = JSON.parse(portfolioJson.value || "{}");
        currentJson.avatar = data.url;
        portfolioJson.value = JSON.stringify(currentJson, null, 2);
        
        uploadStatus.textContent = "Uploaded! Click 'Save draft' then 'Publish'.";
        uploadStatus.style.color = "#86efac";
      } catch (err) {
        console.error(err);
        uploadStatus.textContent = "Error: " + err.message;
        uploadStatus.style.color = "#fca5a5";
      }
    });
  }
  // ---------------------------------------
`;

if (!js.includes("const avatarUpload")) {
  js = js.replace("loadDashboard().catch(err => console.error(err));", newLogic + "\n  loadDashboard().catch(err => console.error(err));");
}

fs.writeFileSync(adminJsFile, js, 'utf8');
console.log('[2/2] Patched admin.js — updated to use /api/upload and show real errors');
console.log('SUCCESS. Now restart the server.');