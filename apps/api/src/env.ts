import * as fs from 'fs';
import * as path from 'path';

function parseEnvLine(line: string): [string, string] | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const eq = trimmed.indexOf('=');
  if (eq <= 0) return null;
  const key = trimmed.slice(0, eq).trim();
  let val = trimmed.slice(eq + 1).trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1);
  } else {
    // Strip trailing inline comments when unquoted
    const hashIdx = val.indexOf(' #');
    if (hashIdx >= 0) val = val.slice(0, hashIdx).trim();
  }
  return [key, val];
}

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const parsed = parseEnvLine(line);
    if (!parsed) continue;
    const [k, v] = parsed;
    if (process.env[k] === undefined || process.env[k] === '') {
      process.env[k] = v;
    }
  }
}

// Load local .env first, then monorepo root .env for missing values
const cwd = process.cwd();
loadEnvFile(path.join(cwd, '.env'));
let dir = cwd;
for (let i = 0; i < 4; i++) {
  const candidate = path.join(dir, '.env');
  loadEnvFile(candidate);
  if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) break;
  const parent = path.dirname(dir);
  if (parent === dir) break;
  dir = parent;
}
