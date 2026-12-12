const fs = require('fs');
const path = require('path');

const schemaPath = path.resolve('D:/Auto-tool-facebook/prisma/schema.prisma');
const clientDir = path.resolve('D:/Auto-tool-facebook/prisma/client');

// Read the schema to check for issues
const schemaContent = fs.readFileSync(schemaPath, 'utf8');

console.log('Schema file size:', schemaContent.length);
console.log('Has BOM:', schemaContent.startsWith('\uFEFF'));
console.log('First 100 chars:', JSON.stringify(schemaContent.substring(0, 100)));

// Check for common issues
const issues = [];

// Check for trailing newline at end
if (schemaContent.endsWith('\n\n')) {
  issues.push('Double trailing newline');
}
if (!schemaContent.endsWith('\n') && schemaContent.length > 0) {
  issues.push('No trailing newline');
}

// Check for \r\n line endings
if (schemaContent.includes('\r\n')) {
  issues.push('CRLF line endings');
}

// Check for null bytes
if (schemaContent.includes('\u0000')) {
  issues.push('Null bytes found');
}

if (issues.length > 0) {
  console.log('Potential issues:', issues);
} else {
  console.log('No obvious issues found in file content');
}

// Try to require @prisma/client/generator
try {
  // Delete any existing prisma client
  const clientDirExists = fs.existsSync(clientDir);
  if (clientDirExists) {
    const files = fs.readdirSync(clientDir);
    console.log('Existing client dir has', files.length, 'items');
  }
  
  console.log('Attempting to generate Prisma Client...');
  
  // Try using the prisma binary through require
  const prismaPath = path.resolve('./node_modules/.pnpm/prisma@5.10.0/node_modules/prisma/build/index.js');
  if (fs.existsSync(prismaPath)) {
    console.log('Prisma binary found at:', prismaPath);
  }
  
} catch (error) {
  console.error('Error during generation attempt:', error.message);
}

console.log('Done');