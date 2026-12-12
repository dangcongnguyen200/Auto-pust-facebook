import { resolveStorageRoot } from '@ama/shared';
import { LocalStorageProvider } from './local-storage.provider';
import type { StorageProvider } from './storage.interface';

export function createStorageProvider(): StorageProvider {
  const provider =
    (process.env as { STORAGE_PROVIDER?: string })['STORAGE_PROVIDER'] ?? 'local';
  if (provider === 's3') {
    throw new Error('S3 storage provider not yet implemented');
  }
  return new LocalStorageProvider(resolveStorageRoot());
}
