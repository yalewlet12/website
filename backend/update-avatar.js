const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('C:/Users/Administrator/portfolio-website/backend/data/portfolio.db');

const row = db.prepare('SELECT draft_content FROM portfolio WHERE id=1').get();
if (!row || !row.draft_content) {
  console.log('Error: No content in DB.');
  process.exit(1);
}

const obj = JSON.parse(row.draft_content);
obj.avatar = '/uploads/IMG_20261025_174537_109.jpg'; // Add the image path
const s = JSON.stringify(obj);

db.prepare("UPDATE portfolio SET draft_content=?, pub_content=?, updated_at=datetime('now') WHERE id=1").run(s, s);
console.log('Avatar path saved to database!');