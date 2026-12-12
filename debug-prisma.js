const fs = require('fs');
const path = require('path');

const schemaPath = path.resolve('D:/Auto-tool-facebook/prisma/schema.prisma');
const content = fs.readFileSync(schemaPath, 'utf8');

console.log('File size:', content.length);
console.log('Has BOM:', content.startsWith('\uFEFF'));
console.log('First 30 chars:', JSON.stringify(content.substring(0, 30)));
console.log('Last 30 chars:', JSON.stringify(content.substring(content.length - 30)));

// Check for common invalid characters
const invalidPatterns = [
  { pattern: /[\r\n]+$/, desc: 'trailing newlines' },
  { pattern: /\uFEFF/, desc: 'BOM character' },
  { pattern: /[\x00-\x08\x0E-\x1F]/, desc: 'control characters' }
];

for (const { pattern, desc } of invalidPatterns) {
  const matches = content.match(pattern);
  if (matches) {
    console.log(`Found ${desc}:`, matches.slice(0, 5));
  }
}

// Try writing the file back without BOM
const cleaned = content.replace(/^\uFEFF/, '');
if (content !== cleaned) {
  fs.writeFileSync(schemaPath, cleaned, 'utf8');
  console.log('Removed BOM and rewrote file');
}

console.log('Done');