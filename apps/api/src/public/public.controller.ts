import { Controller, Get, HttpStatus, Inject, Param, Query, Res } from '@nestjs/common';
import {
  publicCampaignPreviewResponseSchema,
  publicEventPreviewResponseSchema,
  publicGroupPreviewResponseSchema,
  publicOrganizationPreviewResponseSchema,
  publicHomeResponseSchema,
  publicSitemapResponseSchema,
  publicPostPreviewResponseSchema,
  publicProfilePreviewResponseSchema,
  publicListQuerySchema,
  publicEventListResponseSchema,
  publicCityListResponseSchema,
  publicCityResponseSchema,
  publicDistrictListResponseSchema,
  publicDistrictResponseSchema,
  authDiscoveryQuerySchema,
  authDiscoveryResponseSchema,
} from '@sosyospark/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import type { Response } from 'express';
import { PublicService } from './public.service.js';

/**
 * Giriş gerektirmeyen salt-okunur önizleme uçları (SEO/Google index).
 * Yanıtlar herkese açık önbelleğe alınabilir; oturum çerezi okunmaz.
 */
@Controller('public')
export class PublicController {
  constructor(@Inject(PublicService) private readonly publicService: PublicService) {}

  @Get('discovery/events')
  async discovery(
    @Query(new ZodValidationPipe(authDiscoveryQuerySchema)) query: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    return authDiscoveryResponseSchema.parse(
      await this.publicService.discoveryEvents(authDiscoveryQuerySchema.parse(query)),
    );
  }

  @Get('home')
  async home(@Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    return publicHomeResponseSchema.parse(await this.publicService.home());
  }

  @Get('sitemap')
  async sitemap(@Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    return publicSitemapResponseSchema.parse(await this.publicService.sitemap());
  }

  @Get('lists/events')
  async listEvents(
    @Query(new ZodValidationPipe(publicListQuerySchema)) query: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    setPublicCache(res);
    return publicEventListResponseSchema.parse(
      await this.publicService.eventList(publicListQuerySchema.parse(query)),
    );
  }

  @Get('lists/groups')
  async listGroups(
    @Query(new ZodValidationPipe(publicListQuerySchema)) query: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    setPublicCache(res);
    return publicEventListResponseSchema.parse(
      await this.publicService.groupList(publicListQuerySchema.parse(query)),
    );
  }

  @Get('lists/organizations')
  async listOrganizations(
    @Query(new ZodValidationPipe(publicListQuerySchema)) query: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    setPublicCache(res);
    return publicEventListResponseSchema.parse(
      await this.publicService.organizationList(publicListQuerySchema.parse(query)),
    );
  }

  @Get('lists/campaigns')
  async listCampaigns(
    @Query(new ZodValidationPipe(publicListQuerySchema)) query: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    setPublicCache(res);
    return publicEventListResponseSchema.parse(
      await this.publicService.campaignList(publicListQuerySchema.parse(query)),
    );
  }

  @Get('cities')
  async cities(@Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    return publicCityListResponseSchema.parse(await this.publicService.cityList());
  }

  @Get('cities/:slug')
  async city(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    const hub = await this.publicService.cityHub(slug);
    if (!hub) {
      res.status(HttpStatus.NOT_FOUND);
      return { city: null };
    }
    return publicCityResponseSchema.parse(hub);
  }

  @Get('districts')
  async districts(@Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    return publicDistrictListResponseSchema.parse(await this.publicService.districtList());
  }

  @Get('districts/:province/:district')
  async district(
    @Param('province') province: string,
    @Param('district') district: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    setPublicCache(res);
    const hub = await this.publicService.districtHub(province, district);
    if (!hub) {
      res.status(HttpStatus.NOT_FOUND);
      return { district: null };
    }
    return publicDistrictResponseSchema.parse(hub);
  }

  @Get('events/:slug')
  async event(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    return publicEventPreviewResponseSchema.parse({
      event: await this.publicService.eventPreview(slug),
    });
  }

  @Get('events/:slug/cover')
  async eventCover(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    const result = await this.publicService.eventCover(slug);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK);
    return result.file;
  }

  @Get('groups/:slug')
  async group(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    return publicGroupPreviewResponseSchema.parse({
      group: await this.publicService.groupPreview(slug),
    });
  }

  @Get('groups/:slug/avatar')
  async groupAvatar(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    const result = await this.publicService.groupImage(slug, 'avatar');
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK);
    return result.file;
  }

  @Get('groups/:slug/cover')
  async groupCover(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    const result = await this.publicService.groupImage(slug, 'cover');
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK);
    return result.file;
  }

  @Get('organizations/:slug')
  async organization(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    return publicOrganizationPreviewResponseSchema.parse({
      organization: await this.publicService.organizationPreview(slug),
    });
  }

  @Get('organizations/:slug/media/logo')
  async organizationLogo(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    const result = await this.publicService.organizationImage(slug, 'logo');
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK);
    return result.file;
  }

  @Get('organizations/:slug/media/cover')
  async organizationCover(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    const result = await this.publicService.organizationImage(slug, 'cover');
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK);
    return result.file;
  }

  @Get('campaigns/:publicId')
  async campaign(@Param('publicId') publicId: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    return publicCampaignPreviewResponseSchema.parse({
      campaign: await this.publicService.campaignPreview(publicId),
    });
  }

  @Get('profiles/:username')
  async profile(@Param('username') username: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    return publicProfilePreviewResponseSchema.parse({
      profile: await this.publicService.profilePreview(username),
    });
  }

  @Get('profiles/:username/avatar')
  async profileAvatar(
    @Param('username') username: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    setPublicCache(res);
    const result = await this.publicService.profileImage(username, 'avatar');
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK);
    return result.file;
  }

  @Get('profiles/:username/cover')
  async profileCover(
    @Param('username') username: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    setPublicCache(res);
    const result = await this.publicService.profileImage(username, 'cover');
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK);
    return result.file;
  }

  @Get('posts/:publicId')
  async post(@Param('publicId') publicId: string, @Res({ passthrough: true }) res: Response) {
    setPublicCache(res);
    return publicPostPreviewResponseSchema.parse({
      post: await this.publicService.postPreview(publicId),
    });
  }

  @Get('posts/:publicId/media/:mediaId')
  async postMedia(
    @Param('publicId') publicId: string,
    @Param('mediaId') mediaId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    setPublicCache(res);
    const result = await this.publicService.postMediaFile(publicId, mediaId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK);
    return result.file;
  }

  @Get('campaigns/:publicId/image')
  async campaignImage(
    @Param('publicId') publicId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    setPublicCache(res);
    const result = await this.publicService.campaignImage(publicId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK);
    return result.file;
  }
}

function setPublicCache(res: Response): void {
  res.setHeader('Cache-Control', 'public, max-age=300');
}
