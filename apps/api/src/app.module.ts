import { NeighborhoodsModule } from './neighborhoods/neighborhoods.module.js';
import { MobileModule } from './mobile/mobile.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { SupportModule } from './support/support.module.js';
import { PassportModule } from './passport/passport.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { LocationsModule } from './locations/locations.module.js';
import { PostsModule } from './posts/posts.module.js';
import { NewsModule } from './news/news.module.js';
import { GroupsModule } from './groups/groups.module.js';
import { SocialModule } from './social/social.module.js';
import { EventsModule } from './events/events.module.js';
import { OrganizationsModule } from './organizations/organizations.module.js';
import { AuctionsModule } from './auctions/auctions.module.js';
import { FinanceModule } from './finance/finance.module.js';
import { PremiumModule } from './premium/premium.module.js';
import { AdsModule } from './ads/ads.module.js';
import { ModerationModule } from './moderation/moderation.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { StoriesModule } from './stories/stories.module.js';
import { SystemMessagesModule } from './system-messages/system-messages.module.js';
import { CampaignsModule } from './campaigns/campaigns.module.js';
import { DiscoverModule } from './discover/discover.module.js';
import { SavedModule } from './saved/saved.module.js';
import { BadgesModule } from './badges/badges.module.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { GroupChatModule } from './group-chat/group-chat.module.js';
import { GovernanceModule } from './governance/governance.module.js';
import { SurveyModule } from './survey/survey.module.js';
import { RecommendationsModule } from './recommendations/recommendations.module.js';
import { ChatSafetyModule } from './chat-safety/chat-safety.module.js';
import { ShowcaseModule } from './showcase/showcase.module.js';
import { EventHostingModule } from './event-hosting/event-hosting.module.js';
import { PublicModule } from './public/public.module.js';
import { StorageModule } from './posts/storage.module.js';
import { UploadSecurityInterceptor } from './posts/upload-security.interceptor.js';
import { MediaCacheInterceptor } from './common/media-cache.interceptor.js';
import { AdminAuditInterceptor } from './common/admin-audit.interceptor.js';

@Module({
  imports: [
    MobileModule,
    NeighborhoodsModule,
    ReviewsModule,
    SupportModule,
    PassportModule,
    HealthModule,
    AuthModule,
    LocationsModule,
    SocialModule,
    PostsModule,
    NewsModule,
    GroupsModule,
    EventsModule,
    OrganizationsModule,
    FinanceModule,
    PremiumModule,
    AdsModule,
    AuctionsModule,
    ModerationModule,
    NotificationsModule,
    RealtimeModule,
    StoriesModule,
    SystemMessagesModule,
    CampaignsModule,
    DiscoverModule,
    SavedModule,
    BadgesModule,
    MessagingModule,
    GroupChatModule,
    GovernanceModule,
    SurveyModule,
    RecommendationsModule,
    ChatSafetyModule,
    ShowcaseModule,
    EventHostingModule,
    PublicModule,
    StorageModule,
  ],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: AdminAuditInterceptor },
    { provide: APP_INTERCEPTOR, useClass: UploadSecurityInterceptor },
    { provide: APP_INTERCEPTOR, useClass: MediaCacheInterceptor },
  ],
})
export class AppModule {}
