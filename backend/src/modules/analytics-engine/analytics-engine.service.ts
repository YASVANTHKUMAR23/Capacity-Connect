import { Injectable, ForbiddenException } from '@nestjs/common';
import {
  AdminAnalysisAnalytics,
  AdminDashboardAnalytics,
  AnalyticsFilterParams,
  TraineeDashboardAnalytics,
  TrainerDashboardAnalytics,
} from './analytics.types';
import { AnalyticsRepository } from './analytics.repository';
import { buildAdminDashboardAnalytics } from './dashboards/admin-dashboard.builder';
import { buildAdminAnalysisAnalytics } from './dashboards/admin-analysis.builder';
import { buildTrainerDashboardAnalytics } from './dashboards/trainer-dashboard.builder';
import { buildTraineeDashboardAnalytics } from './dashboards/trainee-dashboard.builder';

@Injectable()
export class AnalyticsEngineService {
  constructor(private readonly repository: AnalyticsRepository) {}

  async getAdminDashboard(filters?: AnalyticsFilterParams): Promise<AdminDashboardAnalytics> {
    const snapshot = await this.repository.getOrganizationSnapshot();
    return buildAdminDashboardAnalytics(snapshot, filters);
  }

  async getAdminAnalysis(filters?: AnalyticsFilterParams): Promise<AdminAnalysisAnalytics> {
    const snapshot = await this.repository.getOrganizationSnapshot();
    return buildAdminAnalysisAnalytics(snapshot, filters);
  }

  async getTrainerDashboard(
    trainerId: string,
    filters?: AnalyticsFilterParams,
  ): Promise<TrainerDashboardAnalytics> {
    if (!trainerId) {
      throw new ForbiddenException('Trainer identity is required for trainer analytics.');
    }
    const snapshot = await this.repository.getTrainerSnapshot(trainerId);
    return buildTrainerDashboardAnalytics(trainerId, snapshot, filters);
  }

  async getTraineeDashboard(
    traineeId: string,
    filters?: AnalyticsFilterParams,
  ): Promise<TraineeDashboardAnalytics> {
    if (!traineeId) {
      throw new ForbiddenException('Trainee identity is required for trainee analytics.');
    }
    const snapshot = await this.repository.getTraineeSnapshot(traineeId);
    return buildTraineeDashboardAnalytics(traineeId, snapshot, filters);
  }

  // Backward-compatible adapter shapes for existing callers
  async getLegacyAdminDashboardData(filters?: AnalyticsFilterParams) {
    const dashboard = await this.getAdminDashboard(filters);
    return {
      totals: {
        users: dashboard.totals.users,
        activeUsers: dashboard.totals.activeUsers,
        trainers: dashboard.totals.trainers,
        trainees: dashboard.totals.trainees,
        courses: dashboard.totals.courses,
        activeCourses: dashboard.totals.activeCourses,
        enrollments: dashboard.totals.enrollments,
        certificatesIssued: dashboard.totals.certificatesIssued,
        recentLogsCount: dashboard.recentLogsCount,
      },
      monthlyEnrollments: dashboard.monthlyEnrollments,
      divisionStats: dashboard.divisionStats,
      analytics: dashboard,
    };
  }
}
