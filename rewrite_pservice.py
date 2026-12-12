#!/usr/bin/env python3
import sys

filepath = 'D:/Auto-tool-facebook/apps/api/src/modules/website-profiles/website-profile.service.ts'

with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

# Replace the failureHistory declaration with proper type handling
# The issue is that Prisma returns JsonArray/JsonValue which doesn't match the expected type
# We'll use 'as any' to bypass the type check

old_declaration = 'const failureHistory = profile.failureHistory as any'
new_declaration = 'const failureHistory = profile.failureHistory as any || []'

if old_declaration in content:
    content = content.replace(old_declaration, new_declaration)
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
    print('File rewritten successfully')
else:
    print('Pattern not found, checking current state...')
    # Print lines around 108 for debugging
    lines = content.split('\n')
    for i in range(max(0, 105), min(len(lines), 115)):
        print(f'{i+1}: {repr(lines[i])}')