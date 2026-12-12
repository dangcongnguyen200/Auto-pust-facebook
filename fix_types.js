const fs = require('fs');
let path1 = 'D:/Auto-tool-facebook/apps/api/src/modules/website-profiles/website-profile.service.ts';
let path2 = 'D:/Auto-tool-facebook/apps/api/src/modules/external-website/external-website.service.ts';
let c1 = fs.readFileSync(path1, 'utf8');
let c2 = fs.readFileSync(path2, 'utf8');

// Fix 1: website-profile.service.ts - add parentheses around the cast
c1 = c1.replace(
  'const failureHistory = profile.failureHistory as Array<{',
  'const failureHistory = (profile.failureHistory as Array<{'
);
fs.writeFileSync(path1, c1);
console.log('Fixed website-profile.service.ts');

// Fix 2: external-website.service.ts - already fixed earlier, check if needed
// (syncLastAttempt and metadataLastChecked already made optional)

console.log('All fixes applied');