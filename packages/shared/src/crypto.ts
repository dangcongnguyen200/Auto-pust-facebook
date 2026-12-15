import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const ENC_PREFIX = 'enc:v1:';

function deriveKey(): Buffer {
  const raw = (process.env as Record<string, string | undefined>)['ENCRYPTION_KEY'];
  if (!raw) {
    throw new Error('ENCRYPTION_KEY is required in environment variables. Set ENCRYPTION_KEY in .env production.');
  }
  return crypto.createHash('sha256').update(raw).digest();
}

/** Encrypt sensitive secret using AES-256-GCM. Safe no-op for empty strings. */
export function encryptSecret(plain: string): string {
  if (!plain) return plain;
  if (plain.startsWith(ENC_PREFIX)) return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/** Decrypt AES-256-GCM secret; returns input as-is if it was stored before encryption was enabled. */
export function decryptSecret(stored: string): string {
  if (!stored || !stored.startsWith(ENC_PREFIX)) return stored;
  const parts = stored.slice(ENC_PREFIX.length).split(':');
  if (parts.length !== 3) return stored;
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    deriveKey(),
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/** Mask secret for safe API/UI display without ever exposing raw key/token. */
export function maskSecret(value?: string | null): string | null {
  if (!value) return null;
  const plain = decryptSecret(value);
  if (plain.length <= 8) return '********';
  return `${plain.slice(0, 4)}****${plain.slice(-4)}`;
}

/** Locate monorepo root by walking upward for pnpm-workspace.yaml. */
export function findMonorepoRoot(startDir = process.cwd()): string {
  let dir = path.resolve(startDir);
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(startDir);
}

/** Resolve unified STORAGE_ROOT shared across API and Worker. */
export function resolveStorageRoot(startDir = process.cwd()): string {
  const configured = (process.env as Record<string, string | undefined>)['STORAGE_ROOT'];
  if (configured && configured.trim().length > 0) {
    return path.resolve(configured.trim());
  }
  return path.join(findMonorepoRoot(startDir), 'storage');
}
