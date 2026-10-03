import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  adminAuctionBidsResponseSchema,
  adminAuctionResponseSchema,
  adminAuctionsResponseSchema,
  adminAuctionQuerySchema,
  auctionBidRequestSchema,
  auctionCursorQuerySchema,
  auctionEligibilityResponseSchema,
  auctionOkResponseSchema,
  auctionAccessResponseSchema,
  auctionReasonRequestSchema,
  auctionResponseSchema,
  auctionsResponseSchema,
  createAuctionRequestSchema,
  disqualifyAuctionBidRequestSchema,
  myAuctionBidResponseSchema,
  myAuctionBidsResponseSchema,
  selectAuctionWinnerRequestSchema,
  updateAuctionRequestSchema,
} from '@sosyospark/contracts/auctions';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { AuctionsService } from './auctions.service.js';

@Controller('auctions')
export class AuctionsController {
  constructor(
    @Inject(AuctionsService) private readonly auctions: AuctionsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @Query(new ZodValidationPipe(auctionCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = auctionCursorQuerySchema.parse(query);
    return auctionsResponseSchema.parse(await this.auctions.listBusiness(scope, input));
  }

  @Get('access')
  @UseGuards(SessionGuard)
  async access(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return auctionAccessResponseSchema.parse({
      allowed: await this.auctions.hasBusinessAuctionAccess(auth.user.id),
    });
  }

  @Get('my-bids')
  @UseGuards(SessionGuard)
  async myBids(
    @Query(new ZodValidationPipe(auctionCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = auctionCursorQuerySchema.parse(query);
    return myAuctionBidsResponseSchema.parse(await this.auctions.myBids(auth.user.id, input));
  }

  @Get(':publicId')
  @UseGuards(SessionGuard)
  async get(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return auctionResponseSchema.parse({
      auction: await this.auctions.getBusiness(scope, publicId),
    });
  }

  @Get(':publicId/eligibility')
  @UseGuards(SessionGuard)
  async eligibility(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return auctionEligibilityResponseSchema.parse({
      eligibility: await this.auctions.eligibility(scope, publicId),
    });
  }

  @Post(':publicId/bids')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async createBid(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(auctionBidRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return myAuctionBidResponseSchema.parse({
      bid: await this.auctions.upsertBid(
        scope,
        publicId,
        auctionBidRequestSchema.parse(body),
        false,
      ),
    });
  }

  @Patch(':publicId/bids/mine')
  @UseGuards(OriginGuard, SessionGuard)
  async updateBid(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(auctionBidRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return myAuctionBidResponseSchema.parse({
      bid: await this.auctions.upsertBid(
        scope,
        publicId,
        auctionBidRequestSchema.parse(body),
        true,
      ),
    });
  }

  @Delete(':publicId/bids/mine')
  @UseGuards(OriginGuard, SessionGuard)
  async withdrawBid(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.auctions.withdrawBid(scope, publicId);
    return auctionOkResponseSchema.parse({ ok: true });
  }

  @Get(':publicId/bids/mine')
  @UseGuards(SessionGuard)
  async myBid(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return myAuctionBidResponseSchema.parse({ bid: await this.auctions.myBid(scope, publicId) });
  }

  @Get('/mine/list')
  @UseGuards(SessionGuard)
  async mine(
    @Query(new ZodValidationPipe(auctionCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = auctionCursorQuerySchema.parse(query);
    return myAuctionBidsResponseSchema.parse(await this.auctions.myBids(auth.user.id, input));
  }
}

@Controller('auction-bids')
export class AuctionBidsController {
  constructor(@Inject(AuctionsService) private readonly auctions: AuctionsService) {}

  @Get('mine')
  @UseGuards(SessionGuard)
  async mine(
    @Query(new ZodValidationPipe(auctionCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = auctionCursorQuerySchema.parse(query);
    return myAuctionBidsResponseSchema.parse(await this.auctions.myBids(auth.user.id, input));
  }
}

@Controller('admin/auction-penalties')
export class AuctionPenaltiesController {
  constructor(
    @Inject(AuctionsService) private readonly auctions: AuctionsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Post(':publicId/resolve')
  @UseGuards(OriginGuard, SessionGuard)
  async resolve(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(auctionReasonRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.auctions.resolvePenalty(
      scope,
      publicId,
      auctionReasonRequestSchema.parse(body).reason,
    );
    return auctionOkResponseSchema.parse({ ok: true });
  }
}

@Controller('admin/auctions')
export class AdminAuctionsController {
  constructor(
    @Inject(AuctionsService) private readonly auctions: AuctionsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async create(
    @Body(new ZodValidationPipe(createAuctionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminAuctionResponseSchema.parse({
      auction: await this.auctions.create(scope, createAuctionRequestSchema.parse(body)),
    });
  }

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @Query(new ZodValidationPipe(adminAuctionQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = adminAuctionQuerySchema.parse(query);
    return adminAuctionsResponseSchema.parse(await this.auctions.listAdmin(scope, input));
  }

  @Get(':publicId')
  @UseGuards(SessionGuard)
  async get(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminAuctionResponseSchema.parse({
      auction: await this.auctions.getAdmin(scope, publicId),
    });
  }

  @Patch(':publicId')
  @UseGuards(OriginGuard, SessionGuard)
  async update(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updateAuctionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminAuctionResponseSchema.parse({
      auction: await this.auctions.update(scope, publicId, updateAuctionRequestSchema.parse(body)),
    });
  }

  @Post(':publicId/open')
  @UseGuards(OriginGuard, SessionGuard)
  async open(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminAuctionResponseSchema.parse({
      auction: await this.auctions.transition(scope, publicId, 'open'),
    });
  }

  @Post(':publicId/close')
  @UseGuards(OriginGuard, SessionGuard)
  async close(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminAuctionResponseSchema.parse({
      auction: await this.auctions.transition(scope, publicId, 'close'),
    });
  }

  @Post(':publicId/cancel')
  @UseGuards(OriginGuard, SessionGuard)
  async cancel(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(auctionReasonRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminAuctionResponseSchema.parse({
      auction: await this.auctions.cancel(
        scope,
        publicId,
        auctionReasonRequestSchema.parse(body).reason,
      ),
    });
  }

  @Get(':publicId/bids')
  @UseGuards(SessionGuard)
  async bids(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(auctionCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = auctionCursorQuerySchema.parse(query);
    return adminAuctionBidsResponseSchema.parse(
      await this.auctions.adminBids(scope, publicId, input),
    );
  }

  @Post(':publicId/bids/:bidPublicId/disqualify')
  @UseGuards(OriginGuard, SessionGuard)
  async disqualify(
    @Param('publicId') publicId: string,
    @Param('bidPublicId') bidPublicId: string,
    @Body(new ZodValidationPipe(disqualifyAuctionBidRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.auctions.disqualify(
      scope,
      publicId,
      bidPublicId,
      disqualifyAuctionBidRequestSchema.parse(body),
    );
    return auctionOkResponseSchema.parse({ ok: true });
  }

  @Post(':publicId/select-winner')
  @UseGuards(OriginGuard, SessionGuard)
  async selectWinner(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(selectAuctionWinnerRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminAuctionResponseSchema.parse({
      auction: await this.auctions.selectWinner(
        scope,
        publicId,
        selectAuctionWinnerRequestSchema.parse(body),
      ),
    });
  }

  @Post(':publicId/payment/confirm-manual')
  @UseGuards(OriginGuard, SessionGuard)
  async confirmManual(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminAuctionResponseSchema.parse({
      auction: await this.auctions.paymentAction(scope, publicId, 'confirm'),
    });
  }

  @Post(':publicId/payment/mark-default')
  @UseGuards(OriginGuard, SessionGuard)
  async markDefault(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminAuctionResponseSchema.parse({
      auction: await this.auctions.paymentAction(scope, publicId, 'default'),
    });
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
