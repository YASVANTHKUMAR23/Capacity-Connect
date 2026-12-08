import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { DatabaseModule } from '../../database/database.module';
import { AuditModule } from '../audit/audit.module';
import { EmailModule } from '../email/email.module';
import { AnalyticsEngineModule } from '../analytics-engine/analytics-engine.module';

@Module({
  imports: [DatabaseModule, AuditModule, EmailModule, AnalyticsEngineModule],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
