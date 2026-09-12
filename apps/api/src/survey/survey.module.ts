import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { AdminSurveyController, SurveyController } from './survey.controller.js';
import { SurveyService } from './survey.service.js';

@Module({
  imports: [AuthModule, LocationsModule],
  controllers: [SurveyController, AdminSurveyController],
  providers: [SurveyService],
  exports: [SurveyService],
})
export class SurveyModule {}
