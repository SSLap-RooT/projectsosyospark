import { SecurityEvents, SecurityEventsController } from '../logging/security-events.js';
import { AdminEmailService } from './admin-email.service.js';
import { AdminEmailController } from './admin-email.controller.js';
import { Module } from '@nestjs/common';
import { StorageModule } from '../posts/storage.module.js';
import { AuthController, ProfileController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { MemberAccountGuard } from './account-kind.guard.js';
import { OriginGuard } from './origin.guard.js';
import { PasswordService } from './password.service.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { RateLimitService } from './rate-limit.service.js';
import { SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';
import { TurnstileService } from './turnstile.service.js';

@Module({
  imports: [StorageModule],
  controllers: [SecurityEventsController, AuthController, ProfileController, AdminEmailController],
  providers: [
    SecurityEvents,
    AdminEmailService,
    AuthService,
    SessionService,
    PasswordService,
    PasswordResetMailer,
    RateLimitService,
    TurnstileService,
    SessionGuard,
    OriginGuard,
    MemberAccountGuard,
  ],
  exports: [
    AdminEmailService,
    PasswordService,
    AuthService,
    SessionService,
    SessionGuard,
    OriginGuard,
    MemberAccountGuard,
    RateLimitService,
  ],
})
export class AuthModule {}
