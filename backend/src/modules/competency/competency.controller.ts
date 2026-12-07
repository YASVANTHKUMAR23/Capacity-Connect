import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { LearningActivityStatus } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/interfaces/auth.interface';
import { MatchingService } from './matching.service';
import { TrainerCompetencyService } from './trainer-competency.service';
import { TraineeCompetencyService } from './trainee-competency.service';

@Controller('competency')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CompetencyController {
  constructor(
    private readonly matchingService: MatchingService,
    private readonly trainerCompetency: TrainerCompetencyService,
    private readonly traineeCompetency: TraineeCompetencyService,
  ) {}

  @Get('admin/overview')
  @Roles(Role.ADMIN)
  async getAdminOverview() {
    return {
      success: true,
      data: await this.matchingService.getAdminCompetencyOverview(),
    };
  }

  @Post('admin/recalculate')
  @Roles(Role.ADMIN)
  async recalculateAll() {
    return {
      success: true,
      data: await this.matchingService.recalculateAll(),
    };
  }

  @Post('admin/assign')
  @Roles(Role.ADMIN)
  async allocateTrainer(
    @Body()
    body: {
      traineeId: string;
      trainerId?: string | null;
      subject: string;
      category?: string;
      overrideReason?: string;
    },
  ) {
    return {
      success: true,
      data: await this.matchingService.allocateTrainer(body),
    };
  }

  @Post('admin/assignments/:id/reassign')
  @Roles(Role.ADMIN)
  async reassignTrainee(
    @Param('id') assignmentId: string,
    @Body('trainerId') trainerId: string,
    @Body('overrideReason') overrideReason?: string,
  ) {
    return {
      success: true,
      data: await this.matchingService.reassignTrainee(assignmentId, trainerId, overrideReason),
    };
  }

  @Get('trainee/overview')
  @Roles(Role.TRAINEE)
  async getTraineeOverview(@CurrentUser('userId') traineeId: string) {
    return {
      success: true,
      data: await this.matchingService.getTraineeCompetencyOverview(traineeId),
    };
  }

  @Get('trainee/recommendations')
  @Roles(Role.TRAINEE)
  async getTraineeRecommendations(@CurrentUser('userId') traineeId: string) {
    return {
      success: true,
      data: await this.matchingService.getRecommendationsForTrainee(traineeId),
    };
  }

  @Get('trainee/activities')
  @Roles(Role.TRAINEE)
  async getTraineeActivities(@CurrentUser('userId') traineeId: string) {
    return {
      success: true,
      data: await this.matchingService.getTraineeLearningActivities(traineeId),
    };
  }

  @Get('trainer/overview')
  @Roles(Role.TRAINER, Role.ADMIN)
  async getTrainerOverview(@CurrentUser('userId') trainerId: string) {
    await this.trainerCompetency.safeRecalculateAllForTrainer(trainerId);
    return {
      success: true,
      data: await this.matchingService.getTrainerOverview(trainerId),
    };
  }

  @Get('trainer/assigned-trainees')
  @Roles(Role.TRAINER, Role.ADMIN)
  async getTrainerAssignedTrainees(@CurrentUser('userId') trainerId: string) {
    return {
      success: true,
      data: await this.matchingService.getTrainerAssignedTrainees(trainerId),
    };
  }

  @Post('trainer/activities')
  @Roles(Role.TRAINER, Role.ADMIN)
  async assignLearningActivity(
    @CurrentUser('userId') trainerId: string,
    @Body()
    body: {
      traineeId: string;
      title: string;
      description?: string;
      courseId?: string;
      materialId?: string;
      dueDate?: string;
    },
  ) {
    return {
      success: true,
      data: await this.matchingService.assignLearningActivity(trainerId, body),
    };
  }

  @Patch('activities/:id/status')
  @Roles(Role.TRAINEE, Role.TRAINER, Role.ADMIN)
  async updateLearningActivityStatus(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: string,
    @Param('id') activityId: string,
    @Body('status') status: LearningActivityStatus,
  ) {
    return {
      success: true,
      data: await this.matchingService.updateLearningActivityStatus(userId, role, activityId, status),
    };
  }

  @Post('trainee/recalculate')
  @Roles(Role.TRAINEE)
  async recalculateTrainee(@CurrentUser('userId') traineeId: string) {
    return {
      success: true,
      data: await this.traineeCompetency.recalculateForTrainee(traineeId),
    };
  }
}
