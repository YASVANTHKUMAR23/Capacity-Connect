import { Module } from '@nestjs/common';
import { TrainerController } from './trainer.controller';
import { TrainerService } from './trainer.service';
import { DatabaseModule } from '../../database/database.module';
import { EmailModule } from '../email/email.module';
import { CompetencyModule } from '../competency/competency.module';

@Module({
  imports: [DatabaseModule, EmailModule, CompetencyModule],
  controllers: [TrainerController],
  providers: [TrainerService],
  exports: [TrainerService],
})
export class TrainerModule {}
