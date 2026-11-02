const fs = require('fs');
const path = require('path');
const serverFile = path.join(__dirname, 'server.js');
let sv = fs.readFileSync(serverFile, 'utf8');

// Fix missing requires at the very top
if (!sv.includes("const path = require('path');")) {
  sv = sv.replace("const express = require('express');", "const express = require('express');\nconst path = require('path');\nconst fs = require('fs');");
}

fs.writeFileSync(serverFile, sv, 'utf8');
console.log('SERVER FIXED. Now run: node server.js');