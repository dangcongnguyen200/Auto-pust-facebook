const fs = require('fs');
let content = fs.readFileSync('D:/Auto-tool-facebook/apps/api/src/modules/website-profiles/website-profile.service.ts', 'utf8');

// Find and replace the failureHistory line
// The file has literal \n sequences that need to be actual newlines
const oldLine = 'const failureHistory = profile.failureHistory as any;\\n    const failureHistoryArray = failureHistory || [];\\n    const updatedFailureHistory = failureHistoryArray.filter(';
const newLine = `const failureHistory = profile.failureHistory as any;
    const failureHistoryArray = failureHistory || [];
    const updatedFailureHistory = failureHistoryArray.filter(`;

content = content.replace(oldLine, newLine);

fs.writeFileSync('D:/Auto-tool-facebook/apps/api/src/modules/website-profiles/website-profile.service.ts', content, 'utf8');
console.log('Fixed website-profile.service.ts');