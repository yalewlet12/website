// backend/write-image-upload.js
const fs = require('fs');
const path = require('path');

const serverFile = path.join(__dirname, 'server.js');
const rootDir = path.join(__dirname, '..', 'frontend');
const uploadsDir = path.join(rootDir, 'uploads');
const adminJsFile = path.join(rootDir, 'admin.js');
const adminHtmlFile = path.join(rootDir, 'admin.html');

// 1. Create uploads folder
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  console.log('[created] frontend/uploads directory');
}

let sv = fs.readFileSync(serverFile, 'utf8');

// 2. Add multer to server.js
if (!sv.includes("multer")) {
  sv = sv.replace(
    "const express = require('express');",
    `const express = require('express');\nconst multer = require('multer');`
  );

  const uploadCode = `
// ---------- File Upload Setup ----------
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, '..', 'frontend', 'uploads'));
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });

app.use('/uploads', express.static(path.join(__dirname, '..', 'frontend', 'uploads')));

app.post('/api/admin/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  res.json({ url: '/uploads/' + req.file.filename });
});
// ---------------------------------------

`;
  // Insert before protected admin API
  sv = sv.replace("// ---------- Protected admin API ----------", uploadCode + "// ---------- Protected admin API ----------");
  fs.writeFileSync(serverFile, sv, 'utf8');
  console.log('[patched] server.js — added multer upload route');
} else {
  console.log('[skip] server.js already has multer');
}

// 3. Update admin.html to add a file picker for the avatar
let adminHtml = fs.readFileSync(adminHtmlFile, 'utf8');
if (!adminHtml.includes('id="avatar-upload"')) {
  adminHtml = adminHtml.replace(
    '<p id="portfolio-status" class="status" role="status"></p>',
    `<p id="portfolio-status" class="status" role="status"></p>
      <hr style="margin: 20px 0; border-color: #334155;" />
      <h3>Upload Profile Photo</h3>
      <input type="file" id="avatar-upload" accept="image/*" />
      <p id="upload-status" class="status" role="status"></p>`
  );
  fs.writeFileSync(adminHtmlFile, adminHtml, 'utf8');
  console.log('[patched] admin.html — added avatar upload input');
}

// 4. Update admin.js to handle the upload and insert into JSON
let adminJs = fs.readFileSync(adminJsFile, 'utf8');
if (!adminJs.includes('avatarUpload.addEventListener')) {
  const uploadLogic = `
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
        const res = await fetch("/api/admin/upload", {
          method: "POST",
          credentials: "include",
          body: formData // Note: don't set Content-Type header, browser does it
        });
        
        if (!res.ok) throw new Error("Upload failed");
        const data = await res.json();
        
        // Insert the new URL into the JSON textarea
        let currentJson = JSON.parse(portfolioJson.value || "{}");
        currentJson.avatar = data.url;
        portfolioJson.value = JSON.stringify(currentJson, null, 2);
        
        uploadStatus.textContent = "Uploaded! Click 'Save draft' then 'Publish'.";
        uploadStatus.style.color = "#86efac";
      } catch (err) {
        console.error(err);
        uploadStatus.textContent = "Error uploading image.";
        uploadStatus.style.color = "#fca5a5";
      }
    });
  }
`;
  // Insert before loadDashboard
  adminJs = adminJs.replace("loadDashboard().catch(err => console.error(err));", uploadLogic + "\n  loadDashboard().catch(err => console.error(err));");
  fs.writeFileSync(adminJsFile, adminJs, 'utf8');
  console.log('[patched] admin.js — added upload handler');
}

console.log('Done. Restart the server.');