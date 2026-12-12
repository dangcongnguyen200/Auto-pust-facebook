import fs from 'fs/promises';
import path from 'path';
import { resolveStorageRoot } from '@ama/shared';
import { StorageProvider } from './storage.interface';

export class LocalStorageProvider implements StorageProvider {
  private readonly storageRoot: string;

  constructor(storageRoot?: string) {
    this.storageRoot = path.resolve(storageRoot ?? resolveStorageRoot());
  }

  private resolveSafePath(filePath: string): string {
    const cleanRel = filePath.replace(/^[/\\]+/, '');
    const absolutePath = path.resolve(this.storageRoot, cleanRel);
    const rootWithSep = this.storageRoot.endsWith(path.sep)
      ? this.storageRoot
      : this.storageRoot + path.sep;
    if (
      absolutePath !== this.storageRoot &&
      !absolutePath.startsWith(rootWithSep)
    ) {
      throw new Error('Invalid storage path');
    }
    return absolutePath;
  }

  async save(
    buffer: Buffer,
    filePath: string,
  ): Promise<{ path: string; url: string }> {
    const absolutePath = this.resolveSafePath(filePath);
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, buffer);
    const url = this.getUrl(filePath);
    return { path: absolutePath, url };
  }

  async read(filePath: string): Promise<Buffer> {
    const absolutePath = this.resolveSafePath(filePath);
    try {
      return await fs.readFile(absolutePath);
    } catch {
      throw new Error(`File not found: ${filePath}`);
    }
  }

  async delete(filePath: string): Promise<void> {
    const absolutePath = this.resolveSafePath(filePath);
    try {
      await fs.unlink(absolutePath);
    } catch {
      // Ignore missing files
    }
  }

  async exists(filePath: string): Promise<boolean> {
    const absolutePath = this.resolveSafePath(filePath);
    try {
      await fs.access(absolutePath);
      return true;
    } catch {
      return false;
    }
  }

  getUrl(filePath: string): string {
    const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
    return `/api/static/${normalized}`;
  }
}
