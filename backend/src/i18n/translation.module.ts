import { Global, Module } from '@nestjs/common';
import { TranslationService } from './translation.service';
import { LocalizationService } from './localization.service';
import { DatabaseModule } from '../database/database.module';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [TranslationService, LocalizationService],
  exports: [TranslationService, LocalizationService],
})
export class TranslationModule {}
