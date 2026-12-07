import { Module } from '@nestjs/common';
import { TraineeController } from './trainee.controller';
import { TraineeService } from './trainee.service';
import { DatabaseModule } from '../../database/database.module';
import { CompetencyModule } from '../competency/competency.module';

@Module({
  imports: [DatabaseModule, CompetencyModule],
  controllers: [TraineeController],
  providers: [TraineeService],
  exports: [TraineeService],
})
export class TraineeModule {}
