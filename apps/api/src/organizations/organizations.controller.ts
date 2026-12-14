import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Put,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  type SessionUser,
  acceptOrganizationInvitationRequestSchema,
  createOrganizationInvitationRequestSchema,
  createOrganizationProfileRequestSchema,
  createOrganizationRequestSchema,
  organizationDecisionRequestSchema,
  organizationDocumentResponseSchema,
  organizationDocumentsResponseSchema,
  organizationInvitationsResponseSchema,
  organizationManageResponseSchema,
  organizationMembersResponseSchema,
  organizationMineResponseSchema,
  organizationOkResponseSchema,
  organizationProfileTargetQuerySchema,
  organizationProfileResponseSchema,
  organizationsCursorQuerySchema,
  organizationsResponseSchema,
  createOrganizationAnnouncementSchema,
  organizationAnnouncementResponseSchema,
  organizationAnnouncementsQuerySchema,
  organizationAnnouncementsResponseSchema,
  updateOrganizationAnnouncementSchema,
  updateOrganizationMemberRoleRequestSchema,
  updateOrganizationProfileRequestSchema,
  updateOrganizationRequestSchema,
  uploadOrganizationDocumentRequestSchema,
  createGroupPostRequestSchema,
  createOrganizationMenuCategoryRequestSchema,
  createOrganizationMenuItemRequestSchema,
  createOrganizationMenuItemResponseSchema,
  createPostResponseSchema,
  deletePostResponseSchema,
  feedQuerySchema,
  feedResponseSchema,
  organizationAmenitiesResponseSchema,
  organizationGalleryResponseSchema,
  organizationMenuResponseSchema,
  businessFacilitiesResponseSchema,
  updateBusinessFacilitiesRequestSchema,
  updateOrganizationAmenitiesRequestSchema,
  updateOrganizationMenuCategoryRequestSchema,
  updateOrganizationMenuItemRequestSchema,
  updateOrganizationOpeningHoursRequestSchema,
  uploadPostMediaResponseSchema,
  updateOrganizationPostRequestSchema,
  boostPostRequestSchema,
  boostPostResponseSchema,
} from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { AnnouncementsService } from './announcements.service.js';
import { BusinessProfileService } from './business-profile.service.js';
import { BoostsService } from './boosts.service.js';
import { OrganizationsService } from './organizations.service.js';

@Controller('organizations')
export class OrganizationsController {
  constructor(
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(AnnouncementsService) private readonly announcements: AnnouncementsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(BusinessProfileService) private readonly business: BusinessProfileService,
    @Inject(BoostsService) private readonly boosts: BoostsService,
  ) {}

  @Get('following')
  @UseGuards(SessionGuard, MemberAccountGuard)
  async following(
    @Query(new ZodValidationPipe(organizationsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return organizationsResponseSchema.parse(
      await this.organizations.following(scope, organizationsCursorQuerySchema.parse(query)),
    );
  }

  @Get('mine')
  @UseGuards(SessionGuard)
  async mine(
    @Query(new ZodValidationPipe(organizationsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationMineResponseSchema.parse(
      await this.organizations.mine(auth.user.id, organizationsCursorQuerySchema.parse(query)),
    );
  }

  @Get()
  @UseGuards(SessionGuard, MemberAccountGuard)
  async list(
    @Query(new ZodValidationPipe(organizationsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return organizationsResponseSchema.parse(
      await this.organizations.list(scope, organizationsCursorQuerySchema.parse(query)),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async create(
    @Body(new ZodValidationPipe(createOrganizationRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationManageResponseSchema.parse({
      organization: await this.organizations.create(
        auth.user.id,
        createOrganizationRequestSchema.parse(body),
      ),
    });
  }

  @Get(':slug/posts')
  @UseGuards(SessionGuard)
  async publicPosts(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(feedQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = feedQuerySchema.parse(query);
    return feedResponseSchema.parse(
      await this.business.publicPosts(scope, slug, input.limit, input.cursor),
    );
  }

  @Get(':publicId/posts/manage')
  @UseGuards(SessionGuard)
  async managePosts(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(feedQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = feedQuerySchema.parse(query);
    return feedResponseSchema.parse(
      await this.business.managePosts(scope, publicId, input.limit, input.cursor),
    );
  }

  @Get(':publicId/posts/:postPublicId/media/:mediaId')
  @UseGuards(SessionGuard)
  async managedPostMedia(
    @Param('publicId') publicId: string,
    @Param('postPublicId') postPublicId: string,
    @Param('mediaId') mediaId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const result = await this.business.managedPostMedia(
      publicId,
      auth.user.id,
      postPublicId,
      mediaId,
    );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get(':slug/menu')
  @UseGuards(SessionGuard)
  async publicMenu(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationMenuResponseSchema.parse({
      categories: await this.business.publicMenu(
        await this.locations.buildViewerScope(auth.user.id),
        slug,
      ),
    });
  }

  @Get(':slug/amenities')
  @UseGuards(SessionGuard)
  async publicAmenities(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationAmenitiesResponseSchema.parse({
      amenities: await this.business.publicAmenities(
        await this.locations.buildViewerScope(auth.user.id),
        slug,
      ),
    });
  }

  @Get(':slug/facilities')
  @UseGuards(SessionGuard)
  async publicFacilities(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return businessFacilitiesResponseSchema.parse({
      facilities: await this.business.publicFacilities(
        await this.locations.buildViewerScope(auth.user.id),
        slug,
      ),
    });
  }

  @Get(':slug/gallery')
  @UseGuards(SessionGuard)
  async publicGallery(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationGalleryResponseSchema.parse({
      images: await this.business.publicGallery(
        await this.locations.buildViewerScope(auth.user.id),
        slug,
      ),
    });
  }

  @Get(':publicId/gallery/manage')
  @UseGuards(SessionGuard)
  async manageGallery(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(organizationProfileTargetQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationGalleryResponseSchema.parse({
      images: await this.business.manageGallery(
        publicId,
        auth.user.id,
        organizationProfileTargetQuerySchema.parse(query).profilePublicId,
      ),
    });
  }

  @Get(':slug/gallery/:imagePublicId')
  @UseGuards(SessionGuard)
  async galleryImage(
    @Param('slug') slug: string,
    @Param('imagePublicId') imagePublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const result = await this.business.galleryImageContent(
      await this.locations.buildViewerScope(auth.user.id),
      slug,
      imagePublicId,
    );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get(':slug/media/logo')
  @UseGuards(SessionGuard)
  async publicLogo(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const result = await this.business.publicLogo(
      await this.locations.buildViewerScope(auth.user.id),
      slug,
    );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get(':slug/media/cover')
  @UseGuards(SessionGuard)
  async publicCover(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const result = await this.business.publicCover(
      await this.locations.buildViewerScope(auth.user.id),
      slug,
    );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get(':slug/announcements')
  @UseGuards(SessionGuard)
  async publicAnnouncements(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(organizationAnnouncementsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return organizationAnnouncementsResponseSchema.parse(
      await this.announcements.listPublic(
        scope,
        slug,
        organizationAnnouncementsQuerySchema.parse(query),
      ),
    );
  }

  @Get(':slug')
  @UseGuards(SessionGuard)
  async get(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const organization = await this.organizations.get(scope, slug);
    if (!organization) {
      throw new HttpException(
        { code: 'ORGANIZATION_NOT_FOUND', message: 'ORGANIZATION_NOT_FOUND' },
        404,
      );
    }
    return organizationProfileResponseSchema.parse({
      organization,
    });
  }

  @Post(':slug/follow')
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async follow(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return organizationProfileResponseSchema.parse({
      organization: await this.organizations.follow(scope, slug),
    });
  }

  @Delete(':slug/follow')
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async unfollow(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return organizationProfileResponseSchema.parse({
      organization: await this.organizations.unfollow(scope, slug),
    });
  }

  @Get(':publicId/announcements/manage')
  @UseGuards(SessionGuard)
  async manageAnnouncements(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(organizationAnnouncementsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationAnnouncementsResponseSchema.parse(
      await this.announcements.listManage(
        auth.user.id,
        publicId,
        organizationAnnouncementsQuerySchema.parse(query),
      ),
    );
  }

  @Post(':publicId/announcements')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async createAnnouncement(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(createOrganizationAnnouncementSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationAnnouncementResponseSchema.parse({
      announcement: await this.announcements.create(
        auth.user.id,
        publicId,
        createOrganizationAnnouncementSchema.parse(body),
      ),
    });
  }

  @Patch(':publicId/announcements/:announcementPublicId')
  @UseGuards(OriginGuard, SessionGuard)
  async updateAnnouncement(
    @Param('publicId') publicId: string,
    @Param('announcementPublicId') announcementPublicId: string,
    @Body(new ZodValidationPipe(updateOrganizationAnnouncementSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationAnnouncementResponseSchema.parse({
      announcement: await this.announcements.update(
        auth.user.id,
        publicId,
        announcementPublicId,
        updateOrganizationAnnouncementSchema.parse(body),
      ),
    });
  }

  @Post(':publicId/announcements/:announcementPublicId/publish')
  @UseGuards(OriginGuard, SessionGuard)
  async publishAnnouncement(
    @Param('publicId') publicId: string,
    @Param('announcementPublicId') announcementPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationAnnouncementResponseSchema.parse({
      announcement: await this.announcements.publish(auth.user.id, publicId, announcementPublicId),
    });
  }

  @Post(':publicId/announcements/:announcementPublicId/archive')
  @UseGuards(OriginGuard, SessionGuard)
  async archiveAnnouncement(
    @Param('publicId') publicId: string,
    @Param('announcementPublicId') announcementPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationAnnouncementResponseSchema.parse({
      announcement: await this.announcements.archive(auth.user.id, publicId, announcementPublicId),
    });
  }

  @Post(':publicId/posts')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async createBusinessPost(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(createGroupPostRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return createPostResponseSchema.parse({
      post: await this.business.createPost(
        scope,
        publicId,
        createGroupPostRequestSchema.parse(body),
      ),
    });
  }

  @Post(':publicId/posts/media')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async uploadBusinessPostMedia(
    @Param('publicId') publicId: string,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return uploadPostMediaResponseSchema.parse(
      await this.business.uploadPostMedia(publicId, auth.user.id, body, req.header('content-type')),
    );
  }

  @Patch(':publicId/posts/:postPublicId')
  @UseGuards(OriginGuard, SessionGuard)
  async updateBusinessPost(
    @Param('publicId') publicId: string,
    @Param('postPublicId') postPublicId: string,
    @Body(new ZodValidationPipe(updateOrganizationPostRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return createPostResponseSchema.parse({
      post: await this.business.updatePost(
        scope,
        publicId,
        postPublicId,
        updateOrganizationPostRequestSchema.parse(body),
      ),
    });
  }

  @Delete(':publicId/posts/:postPublicId')
  @UseGuards(OriginGuard, SessionGuard)
  async deleteBusinessPost(
    @Param('publicId') publicId: string,
    @Param('postPublicId') postPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.business.deletePost(publicId, auth.user.id, postPublicId);
    return deletePostResponseSchema.parse({ ok: true });
  }

  @Get(':publicId/posts/:postPublicId/boost')
  @UseGuards(SessionGuard)
  async businessPostBoostStatus(
    @Param('publicId') publicId: string,
    @Param('postPublicId') postPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return boostPostResponseSchema.parse({
      boost: await this.boosts.status(publicId, auth.user.id, postPublicId),
    });
  }

  @Post(':publicId/posts/:postPublicId/boost')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async boostBusinessPost(
    @Param('publicId') publicId: string,
    @Param('postPublicId') postPublicId: string,
    @Body(new ZodValidationPipe(boostPostRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = boostPostRequestSchema.parse(body);
    return boostPostResponseSchema.parse({
      boost: await this.boosts.boost(publicId, auth.user.id, postPublicId, input.packageType),
    });
  }

  @Get(':publicId/menu/manage')
  @UseGuards(SessionGuard)
  async manageMenu(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationMenuResponseSchema.parse({
      categories: await this.business.manageMenu(publicId, auth.user.id),
    });
  }

  @Post(':publicId/menu/categories')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async createMenuCategory(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(createOrganizationMenuCategoryRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationMenuResponseSchema.parse({
      categories: await this.business.createMenuCategory(
        publicId,
        auth.user.id,
        createOrganizationMenuCategoryRequestSchema.parse(body),
      ),
    });
  }

  @Patch(':publicId/menu/categories/:categoryPublicId')
  @UseGuards(OriginGuard, SessionGuard)
  async updateMenuCategory(
    @Param('publicId') publicId: string,
    @Param('categoryPublicId') categoryPublicId: string,
    @Body(new ZodValidationPipe(updateOrganizationMenuCategoryRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationMenuResponseSchema.parse({
      categories: await this.business.updateMenuCategory(
        publicId,
        auth.user.id,
        categoryPublicId,
        updateOrganizationMenuCategoryRequestSchema.parse(body),
      ),
    });
  }

  @Post(':publicId/menu/categories/:categoryPublicId/items')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async createMenuItem(
    @Param('publicId') publicId: string,
    @Param('categoryPublicId') categoryPublicId: string,
    @Body(new ZodValidationPipe(createOrganizationMenuItemRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return createOrganizationMenuItemResponseSchema.parse(
      await this.business.createMenuItem(
        publicId,
        auth.user.id,
        categoryPublicId,
        createOrganizationMenuItemRequestSchema.parse(body),
      ),
    );
  }

  @Patch(':publicId/menu-items/:itemPublicId')
  @UseGuards(OriginGuard, SessionGuard)
  async updateMenuItem(
    @Param('publicId') publicId: string,
    @Param('itemPublicId') itemPublicId: string,
    @Body(new ZodValidationPipe(updateOrganizationMenuItemRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationMenuResponseSchema.parse({
      categories: await this.business.updateMenuItem(
        publicId,
        auth.user.id,
        itemPublicId,
        updateOrganizationMenuItemRequestSchema.parse(body),
      ),
    });
  }

  @Post(':publicId/menu-items/:itemPublicId/image')
  @UseGuards(OriginGuard, SessionGuard)
  async uploadMenuItemImage(
    @Param('publicId') publicId: string,
    @Param('itemPublicId') itemPublicId: string,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationMenuResponseSchema.parse({
      categories: await this.business.uploadMenuItemImage(
        publicId,
        auth.user.id,
        itemPublicId,
        Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0),
        req.header('content-type'),
      ),
    });
  }

  @Get(':slug/menu-items/:itemPublicId/image')
  @UseGuards(SessionGuard)
  async menuItemImage(
    @Param('slug') slug: string,
    @Param('itemPublicId') itemPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const result = await this.business.menuItemImageContent(
      await this.locations.buildViewerScope(auth.user.id),
      slug,
      itemPublicId,
    );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get(':publicId/menu-items/:itemPublicId/image/manage')
  @UseGuards(SessionGuard)
  async managedMenuItemImage(
    @Param('publicId') publicId: string,
    @Param('itemPublicId') itemPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const result = await this.business.managedMenuItemImageContent(
      publicId,
      auth.user.id,
      itemPublicId,
    );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get(':publicId/amenities/manage')
  @UseGuards(SessionGuard)
  async manageAmenities(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationAmenitiesResponseSchema.parse({
      amenities: await this.business.manageAmenities(publicId, auth.user.id),
    });
  }

  @Get(':publicId/facilities/manage')
  @UseGuards(SessionGuard)
  async manageFacilities(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return businessFacilitiesResponseSchema.parse({
      facilities: await this.business.manageFacilities(publicId, auth.user.id),
    });
  }

  @Put(':publicId/facilities')
  @UseGuards(OriginGuard, SessionGuard)
  async updateFacilities(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updateBusinessFacilitiesRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return businessFacilitiesResponseSchema.parse({
      facilities: await this.business.updateFacilities(
        publicId,
        auth.user.id,
        updateBusinessFacilitiesRequestSchema.parse(body),
      ),
    });
  }

  @Put(':publicId/amenities')
  @UseGuards(OriginGuard, SessionGuard)
  async updateAmenities(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updateOrganizationAmenitiesRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationAmenitiesResponseSchema.parse({
      amenities: await this.business.updateAmenities(
        publicId,
        auth.user.id,
        updateOrganizationAmenitiesRequestSchema.parse(body).slugs,
      ),
    });
  }

  @Patch(':publicId/opening-hours')
  @UseGuards(OriginGuard, SessionGuard)
  async updateOpeningHours(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updateOrganizationOpeningHoursRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationManageResponseSchema.parse({
      organization: await this.business.updateOpeningHours(
        publicId,
        auth.user.id,
        updateOrganizationOpeningHoursRequestSchema.parse(body).openingHours,
      ),
    });
  }

  @Post(':publicId/gallery')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async uploadGallery(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(organizationProfileTargetQuerySchema)) query: unknown,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return organizationGalleryResponseSchema.parse({
      images: await this.business.uploadGalleryImage(
        publicId,
        auth.user.id,
        body,
        req.header('content-type'),
        organizationProfileTargetQuerySchema.parse(query).profilePublicId,
      ),
    });
  }

  @Delete(':publicId/gallery/:imagePublicId')
  @UseGuards(OriginGuard, SessionGuard)
  async deleteGallery(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(organizationProfileTargetQuerySchema)) query: unknown,
    @Param('imagePublicId') imagePublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationGalleryResponseSchema.parse({
      images: await this.business.deleteGalleryImage(
        publicId,
        auth.user.id,
        imagePublicId,
        organizationProfileTargetQuerySchema.parse(query).profilePublicId,
      ),
    });
  }

  @Get(':publicId/gallery/:imagePublicId/manage')
  @UseGuards(SessionGuard)
  async managedGalleryImage(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(organizationProfileTargetQuerySchema)) query: unknown,
    @Param('imagePublicId') imagePublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const result = await this.business.managedGalleryImageContent(
      publicId,
      auth.user.id,
      imagePublicId,
      organizationProfileTargetQuerySchema.parse(query).profilePublicId,
    );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get(':publicId/profiles/:profilePublicId/cover')
  @UseGuards(SessionGuard)
  async managedCover(
    @Param('publicId') publicId: string,
    @Param('profilePublicId') profilePublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const result = await this.business.managedCover(publicId, auth.user.id, profilePublicId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Post(':publicId/cover')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OriginGuard, SessionGuard)
  async uploadCover(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(organizationProfileTargetQuerySchema)) query: unknown,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return organizationManageResponseSchema.parse({
      organization: await this.business.uploadCover(
        publicId,
        auth.user.id,
        body,
        req.header('content-type'),
        organizationProfileTargetQuerySchema.parse(query).profilePublicId,
      ),
    });
  }

  @Get(':publicId/manage')
  @UseGuards(SessionGuard)
  async manage(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationManageResponseSchema.parse({
      organization: await this.organizations.manage(publicId, auth.user.id),
    });
  }

  @Post(':publicId/logo')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OriginGuard, SessionGuard)
  async uploadLogo(
    @Param('publicId') publicId: string,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return organizationManageResponseSchema.parse({
      organization: await this.organizations.uploadLogo(
        publicId,
        auth.user.id,
        body,
        req.header('content-type'),
      ),
    });
  }

  @Get(':publicId/logo')
  @UseGuards(SessionGuard)
  async logo(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const result = await this.organizations.logoContent(publicId, auth.user.id);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Patch(':publicId')
  @UseGuards(OriginGuard, SessionGuard)
  async update(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updateOrganizationRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationManageResponseSchema.parse({
      organization: await this.organizations.update(
        publicId,
        auth.user.id,
        updateOrganizationRequestSchema.parse(body),
      ),
    });
  }

  @Post(':publicId/submit')
  @UseGuards(OriginGuard, SessionGuard)
  async submit(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationManageResponseSchema.parse({
      organization: await this.organizations.submit(publicId, auth.user.id),
    });
  }

  @Post(':publicId/profiles')
  @UseGuards(OriginGuard, SessionGuard)
  async createProfile(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(createOrganizationProfileRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationManageResponseSchema.parse({
      organization: await this.organizations.createProfile(
        publicId,
        auth.user.id,
        createOrganizationProfileRequestSchema.parse(body),
      ),
    });
  }

  @Patch(':publicId/profiles/:profilePublicId')
  @UseGuards(OriginGuard, SessionGuard)
  async updateProfile(
    @Param('publicId') publicId: string,
    @Param('profilePublicId') profilePublicId: string,
    @Body(new ZodValidationPipe(updateOrganizationProfileRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = updateOrganizationProfileRequestSchema.parse(body);
    if (
      input.businessHandle !== undefined &&
      (auth.user.accountKind !== 'business' ||
        auth.user.managedOrganization?.publicId !== publicId ||
        auth.user.managedOrganization.profilePublicId !== profilePublicId)
    ) {
      throw new HttpException({ code: 'ORGANIZATION_NOT_FOUND' }, HttpStatus.NOT_FOUND);
    }
    return organizationManageResponseSchema.parse({
      organization: await this.organizations.updateProfile(
        publicId,
        profilePublicId,
        auth.user.id,
        input,
      ),
    });
  }

  @Post(':publicId/profiles/:profilePublicId/submit')
  @UseGuards(OriginGuard, SessionGuard)
  async submitProfile(
    @Param('publicId') publicId: string,
    @Param('profilePublicId') profilePublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationManageResponseSchema.parse({
      organization: await this.organizations.submitProfile(publicId, profilePublicId, auth.user.id),
    });
  }

  @Post(':publicId/documents')
  @UseGuards(OriginGuard, SessionGuard)
  async uploadDocument(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(uploadOrganizationDocumentRequestSchema)) query: unknown,
    @Body() body: Buffer,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
    return organizationDocumentsResponseSchema.parse(
      await this.organizations.uploadDocument(
        publicId,
        auth.user.id,
        uploadOrganizationDocumentRequestSchema.parse(query),
        body,
        contentType,
      ),
    );
  }

  @Get(':publicId/documents')
  @UseGuards(SessionGuard)
  async documents(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationDocumentsResponseSchema.parse(
      await this.organizations.documents(publicId, auth.user.id),
    );
  }

  @Get(':publicId/documents/:documentPublicId')
  @UseGuards(SessionGuard)
  async document(
    @Param('publicId') publicId: string,
    @Param('documentPublicId') documentPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.organizations.documentContent(
      publicId,
      documentPublicId,
      auth.user.id,
      scope,
    );
    res.setHeader('Content-Type', result.object.contentType);
    res.setHeader('X-Organization-Document-Id', result.document.publicId);
    return result.object.file;
  }

  @Post(':publicId/invitations')
  @UseGuards(OriginGuard, SessionGuard)
  async invite(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(createOrganizationInvitationRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationInvitationsResponseSchema.parse(
      await this.organizations.invite(
        publicId,
        auth.user.id,
        createOrganizationInvitationRequestSchema.parse(body),
      ),
    );
  }

  @Get(':publicId/invitations')
  @UseGuards(SessionGuard)
  async invitations(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationInvitationsResponseSchema.parse(
      await this.organizations.invitations(publicId, auth.user.id),
    );
  }

  @Delete(':publicId/members/:username')
  @UseGuards(OriginGuard, SessionGuard)
  async revokeMember(
    @Param('publicId') publicId: string,
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationOkResponseSchema.parse(
      await this.organizations.revokeMember(publicId, username, auth.user.id),
    );
  }

  @Get(':publicId/members')
  @UseGuards(SessionGuard)
  async members(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationMembersResponseSchema.parse(
      await this.organizations.members(publicId, auth.user.id),
    );
  }

  @Patch(':publicId/members/:username/role')
  @UseGuards(OriginGuard, SessionGuard)
  async memberRole(
    @Param('publicId') publicId: string,
    @Param('username') username: string,
    @Body(new ZodValidationPipe(updateOrganizationMemberRoleRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationMembersResponseSchema.parse(
      await this.organizations.changeMemberRole(
        publicId,
        username,
        auth.user.id,
        updateOrganizationMemberRoleRequestSchema.parse(body),
      ),
    );
  }
}

@Controller('organization-invitations')
export class OrganizationInvitationsController {
  constructor(@Inject(OrganizationsService) private readonly organizations: OrganizationsService) {}

  @Post(':publicId/accept')
  @UseGuards(OriginGuard, SessionGuard)
  async accept(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(acceptOrganizationInvitationRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string; email: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return organizationOkResponseSchema.parse(
      await this.organizations.acceptInvitation(
        publicId,
        auth,
        acceptOrganizationInvitationRequestSchema.parse(body),
      ),
    );
  }
}

@Controller('admin/organizations')
export class AdminOrganizationsController {
  constructor(
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('pending')
  @UseGuards(SessionGuard)
  async pending(
    @Query(new ZodValidationPipe(organizationsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return organizationMineResponseSchema.parse(
      await this.organizations.adminPending(scope, organizationsCursorQuerySchema.parse(query)),
    );
  }

  @Get('active')
  @UseGuards(SessionGuard)
  async active(
    @Query(new ZodValidationPipe(organizationsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return organizationMineResponseSchema.parse(
      await this.organizations.adminActive(scope, organizationsCursorQuerySchema.parse(query)),
    );
  }

  @Get(':publicId/logo')
  @UseGuards(SessionGuard)
  async logo(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.organizations.adminLogoContent(scope, publicId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  /**
   * Onay kararı, kabul edilmiş bir zorunlu belgeye bağlıdır; yöneticinin
   * belgeleri görüp karara bağlayabilmesi için liste ucu gerekir.
   */
  @Get(':publicId/documents')
  @UseGuards(SessionGuard)
  async documents(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return organizationDocumentsResponseSchema.parse(
      await this.organizations.adminDocuments(scope, publicId),
    );
  }

  @Post(':publicId/approve')
  @UseGuards(OriginGuard, SessionGuard)
  async approve(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(organizationDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.decide(publicId, 'approve', body, auth, res);
  }

  @Post(':publicId/reject')
  @UseGuards(OriginGuard, SessionGuard)
  async reject(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(organizationDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.decide(publicId, 'reject', body, auth, res);
  }

  @Post(':publicId/request-changes')
  @UseGuards(OriginGuard, SessionGuard)
  async requestChanges(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(organizationDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.decide(publicId, 'request-changes', body, auth, res);
  }

  @Post(':publicId/suspend')
  @UseGuards(OriginGuard, SessionGuard)
  async suspend(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(organizationDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.decide(publicId, 'suspend', body, auth, res);
  }

  @Post(':publicId/close')
  @UseGuards(OriginGuard, SessionGuard)
  async close(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(organizationDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.decide(publicId, 'close', body, auth, res);
  }

  private async decide(
    publicId: string,
    action: 'approve' | 'reject' | 'request-changes' | 'suspend' | 'close',
    body: unknown,
    auth: { user: { id: string } },
    res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return organizationManageResponseSchema.parse({
      organization: await this.organizations.adminDecision(
        scope,
        publicId,
        action,
        organizationDecisionRequestSchema.parse(body),
      ),
    });
  }
}

@Controller('admin/organization-documents')
export class AdminOrganizationDocumentsController {
  constructor(
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get(':publicId')
  @UseGuards(SessionGuard)
  async document(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.organizations.adminDocumentContent(scope, publicId);
    res.setHeader('Content-Type', result.object.contentType);
    res.setHeader('X-Organization-Document-Id', result.document.publicId);
    return result.object.file;
  }

  @Post(':publicId/accept')
  @UseGuards(OriginGuard, SessionGuard)
  async accept(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(organizationDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.review(publicId, 'accept', body, auth, res);
  }

  @Post(':publicId/reject')
  @UseGuards(OriginGuard, SessionGuard)
  async reject(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(organizationDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.review(publicId, 'reject', body, auth, res);
  }

  private async review(
    publicId: string,
    action: 'accept' | 'reject',
    body: unknown,
    auth: { user: { id: string } },
    res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return organizationDocumentResponseSchema.parse({
      document: await this.organizations.reviewDocument(
        scope,
        publicId,
        action,
        organizationDecisionRequestSchema.parse(body),
      ),
    });
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
