export interface StorageProvider {
  save(buffer: Buffer, path: string): Promise<{ path: string; url: string }>;
  read(path: string): Promise<Buffer>;
  delete(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  getUrl(path: string): string;
}