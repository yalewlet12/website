const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const db = new DatabaseSync('C:/Users/Administrator/portfolio-website/backend/data/portfolio.db');
const uploadsDir = path.join(__dirname, '..', 'frontend', 'uploads');

// Find the newest image in the uploads folder
const files = fs.readdirSync(uploadsDir).filter(f => f.endsWith('.jpg') || f.endsWith('.png'));
if (files.length === 0) {
  console.log("ERROR: No images found in the uploads folder! Check Step 1.");
  process.exit(1);
}

// Get the most recently added image
files.sort((a, b) => fs.statSync(path.join(uploadsDir, b)).mtimeMs - fs.statSync(path.join(uploadsDir, a)).mtimeMs);
const newestImage = files[0];

// Update the database
const row = db.prepare('SELECT draft_content FROM portfolio WHERE id=1').get();
const obj = JSON.parse(row.draft_content);
obj.avatar = '/uploads/' + newestImage; 

const s = JSON.stringify(obj);
db.prepare("UPDATE portfolio SET draft_content=?, pub_content=?, updated_at=datetime('now') WHERE id=1").run(s, s);

console.log('SUCCESS! Avatar set to: ' + obj.avatar);