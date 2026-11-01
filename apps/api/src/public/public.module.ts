import { Module } from '@nestjs/common';
import { BadgesModule } from '../badges/badges.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { PublicController } from './public.controller.js';
import { PublicService } from './public.service.js';

@Module({
  imports: [StorageModule, BadgesModule],
  controllers: [PublicController],
  providers: [PublicService],
})
export class PublicModule {}
