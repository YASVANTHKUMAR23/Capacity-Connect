import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { CompetencyPythonBridge } from './competency-python.bridge';
import { TrainerCompetencyService } from './trainer-competency.service';
import { TraineeCompetencyService } from './trainee-competency.service';
import { MatchingService } from './matching.service';
import { CompetencyController } from './competency.controller';

@Module({
  imports: [DatabaseModule],
  controllers: [CompetencyController],
  providers: [
    CompetencyPythonBridge,
    TrainerCompetencyService,
    TraineeCompetencyService,
    MatchingService,
  ],
  exports: [
    CompetencyPythonBridge,
    TrainerCompetencyService,
    TraineeCompetencyService,
    MatchingService,
  ],
})
export class CompetencyModule {}
