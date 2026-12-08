import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { AnalyticsEngineController } from './analytics-engine.controller';
import { AnalyticsRepository } from './analytics.repository';
import { AnalyticsEngineService } from './analytics-engine.service';

@Module({
  imports: [DatabaseModule],
  controllers: [AnalyticsEngineController],
  providers: [AnalyticsRepository, AnalyticsEngineService],
  exports: [AnalyticsEngineService],
})
export class AnalyticsEngineModule {}
