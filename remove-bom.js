const fs = require('fs');
const path = require('path');

const schemaPath = path.resolve('D:/Auto-tool-facebook/prisma/schema.prisma');
let content = fs.readFileSync(schemaPath, 'utf8');

// Remove BOM if present
if (content.startsWith('\uFEFF')) {
  content = content.substring(1);
  fs.writeFileSync(schemaPath, content, 'utf8');
  console.log('BOM removed from schema file');
} else {
  console.log('No BOM found');
}

// Verify
const newContent = fs.readFileSync(schemaPath, 'utf8');
console.log('First char code:', newContent.charCodeAt(0));
console.log('First char:', JSON.stringify(newContent.substring(0, 1)));