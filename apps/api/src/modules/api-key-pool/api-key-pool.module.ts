import { Global, Module } from '@nestjs/common';
import { ApiKeyPoolService } from './api-key-pool.service';
import { ApiKeyPoolController } from './api-key-pool.controller';

@Global()
@Module({
  controllers: [ApiKeyPoolController],
  providers: [ApiKeyPoolService],
  exports: [ApiKeyPoolService],
})
export class ApiKeyPoolModule {}
