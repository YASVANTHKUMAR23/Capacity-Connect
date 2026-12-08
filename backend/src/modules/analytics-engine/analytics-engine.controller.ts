import { Controller, Get, Query, ForbiddenException, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/interfaces/auth.interface';
import { AnalyticsEngineService } from './analytics-engine.service';
import { AnalyticsFilterParams } from './analytics.types';

@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnalyticsEngineController {
  constructor(private readonly analyticsEngine: AnalyticsEngineService) {}

  @Get('admin-dashboard')
  @Roles(Role.ADMIN)
  async getAdminDashboard(@Query() query: AnalyticsFilterParams) {
    return {
      success: true,
      data: await this.analyticsEngine.getAdminDashboard(query),
    };
  }

  @Get('admin-analysis')
  @Roles(Role.ADMIN)
  async getAdminAnalysis(@Query() query: AnalyticsFilterParams) {
    return {
      success: true,
      data: await this.analyticsEngine.getAdminAnalysis(query),
    };
  }

  @Get('trainer-dashboard')
  @Roles(Role.TRAINER, Role.ADMIN)
  async getTrainerDashboard(
    @CurrentUser('userId') currentUserId: string,
    @CurrentUser('role') currentUserRole: Role,
    @Query('trainerId') requestedTrainerId?: string,
    @Query() query?: AnalyticsFilterParams,
  ) {
    const targetTrainerId =
      currentUserRole === Role.ADMIN && requestedTrainerId ? requestedTrainerId : currentUserId;
    if (requestedTrainerId && requestedTrainerId !== currentUserId && currentUserRole !== Role.ADMIN) {
      throw new ForbiddenException('You can only access your own trainer analytics.');
    }
    return {
      success: true,
      data: await this.analyticsEngine.getTrainerDashboard(targetTrainerId, query),
    };
  }

  @Get('trainee-dashboard')
  @Roles(Role.TRAINEE, Role.ADMIN)
  async getTraineeDashboard(
    @CurrentUser('userId') currentUserId: string,
    @CurrentUser('role') currentUserRole: Role,
    @Query('traineeId') requestedTraineeId?: string,
    @Query() query?: AnalyticsFilterParams,
  ) {
    const targetTraineeId =
      currentUserRole === Role.ADMIN && requestedTraineeId ? requestedTraineeId : currentUserId;
    if (requestedTraineeId && requestedTraineeId !== currentUserId && currentUserRole !== Role.ADMIN) {
      throw new ForbiddenException('You can only access your own trainee analytics.');
    }
    return {
      success: true,
      data: await this.analyticsEngine.getTraineeDashboard(targetTraineeId, query),
    };
  }
}
