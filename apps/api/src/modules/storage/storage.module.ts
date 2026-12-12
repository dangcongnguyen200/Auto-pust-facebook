import { Global, Module } from '@nestjs/common';
import { createStorageProvider } from './storage.factory';
import { StaticController } from './static.controller';

export const StorageProvider = {
  provide: 'StorageProvider',
  useFactory: createStorageProvider,
};

/**
 * Global để StaticController (`GET /static/*`) luôn được đăng ký, bất kể
 * module nào import. Trước đây chỉ Video/MediaLibrary/Image import nên route
 * static có thể không tồn tại → mọi media trả 404 → "FILE HỎNG".
 */
@Global()
@Module({
  controllers: [StaticController],
  providers: [StorageProvider],
  exports: [StorageProvider],
})
export class StorageModule {}