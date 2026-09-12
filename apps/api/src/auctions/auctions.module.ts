import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EventHostingModule } from '../event-hosting/event-hosting.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import {
  AuctionBidsController,
  AuctionsController,
  AuctionPenaltiesController,
  AdminAuctionsController,
} from './auctions.controller.js';
import { AuctionsService } from './auctions.service.js';

@Module({
  imports: [AuthModule, LocationsModule, FinanceModule, EventHostingModule],
  controllers: [
    AuctionsController,
    AuctionBidsController,
    AdminAuctionsController,
    AuctionPenaltiesController,
  ],
  providers: [AuctionsService],
  exports: [AuctionsService],
})
export class AuctionsModule {}
