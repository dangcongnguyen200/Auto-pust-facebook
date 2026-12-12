const { generate } = require('@prisma/client/generator');
const fs = require('fs');
const path = require('path');

async function main() {
  const schemaPath = path.resolve('D:/Auto-tool-facebook/prisma/schema.prisma');
  const env = JSON.parse(fs.readFileSync('D:/Auto-tool-facebook/.env', 'utf8'));
  
  // Set required environment variables
  process.env.DATABASE_URL = env.DATABASE_URL?.replace(/^#/, '') || 'postgresql://user:pass@localhost:5432/db';
  process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://ama:ama_password@localhost:5432/ama_db?schema=public';
  
  try {
    await generate({
      schema: schemaPath,
      // out: path.resolve('D:/Auto-tool-facebook/prisma/client'),
    });
    console.log('✅ Prisma Client generated successfully');
  } catch (error) {
    console.error('❌ Failed to generate Prisma Client:', error.message);
    process.exit(1);
  }
}

main();