import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD, APP_FILTER } from '@nestjs/core';

import { configuration } from './config/configuration';
import { DatabaseModule } from './database/database.module';
import { StorageModule } from './storage/storage.module';
import { TranslationModule } from './i18n/translation.module';
import { EventsModule } from './modules/events/events.module';
import { RedisModule } from './modules/redis/redis.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { EmailModule } from './modules/email/email.module';
import { SessionsModule } from './modules/sessions/sessions.module';
import { AuditModule } from './modules/audit/audit.module';
import { AdminModule } from './modules/admin/admin.module';
import { AdminAiModule } from './modules/admin-ai/admin-ai.module';
import { TrainerModule } from './modules/trainer/trainer.module';
import { TraineeModule } from './modules/trainee/trainee.module';
import { DigiLockerModule } from './modules/digilocker/digilocker.module';
import { CompetencyModule } from './modules/competency/competency.module';
import { AnalyticsEngineModule } from './modules/analytics-engine/analytics-engine.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { HttpLoggerMiddleware } from './common/middleware/http-logger.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    StorageModule,
    TranslationModule,
    EventsModule,
    RedisModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 300, // 300 requests per minute to prevent dashboard refresh throttling
      },
    ]),
    DatabaseModule,
    AuthModule,
    UsersModule,
    RolesModule,
    EmailModule,
    SessionsModule,
    AuditModule,
    AdminModule,
    AdminAiModule,
    TrainerModule,
    TraineeModule,
    DigiLockerModule,
    CompetencyModule,
    AnalyticsEngineModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(HttpLoggerMiddleware).forRoutes('*');
  }
}
