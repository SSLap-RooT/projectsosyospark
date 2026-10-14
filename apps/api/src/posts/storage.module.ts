import { Module } from '@nestjs/common';
import { MediaAuditService } from './media-audit.service.js';
import { ObjectStorageService } from './object-storage.service.js';
import { UploadPolicyController } from './upload-policy.controller.js';

@Module({
  controllers: [UploadPolicyController],
  providers: [ObjectStorageService, MediaAuditService],
  exports: [ObjectStorageService, MediaAuditService],
})
export class StorageModule {}
