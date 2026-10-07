import { Module } from '@nestjs/common';
import { ObjectStorageService } from './object-storage.service.js';
import { UploadPolicyController } from './upload-policy.controller.js';

@Module({
  controllers: [UploadPolicyController],
  providers: [ObjectStorageService],
  exports: [ObjectStorageService],
})
export class StorageModule {}
