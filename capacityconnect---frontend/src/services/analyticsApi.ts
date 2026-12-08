import { authFetch } from './authApi';

export type AnalyticsTimeframe = '7d' | '30d' | '90d' | '6m' | '1y' | 'all' | 'custom';

export interface AnalyticsFilterQuery {
  timeframe?: string;
  startDate?: string;
  endDate?: string;
  divisionId?: string;
  courseId?: string;
  subject?: string;
}

export interface AppliedAnalyticsFilters {
  timeframe: AnalyticsTimeframe;
  startDate: string | null;
  endDate: string | null;
  divisionId: string | null;
  courseId: string | null;
  subject: string | null;
}

export interface TrendDelta {
  delta: number | null;
  direction: 'up' | 'down' | 'flat' | 'none';
  label: string;
}

export interface AdminMonthlyEnrollmentPoint {
  month: string;
  year: number;
  enrolled: number;
  completed: number;
  inProgress: number;
}

export interface AdminDivisionMetric {
  id: string;
  name: string;
  zone: string;
  color: string;
  count: number;
  activeTrainees: number;
  enrollments: number;
  completions: number;
  completionRate: number | null;
  avgScore: number | null;
  change: string;
  isPositive: boolean;
}

export interface AdminDashboardAnalytics {
  generatedAt: string;
  appliedFilters: AppliedAnalyticsFilters;
  totals: {
    users: number;
    activeUsers: number;
    trainers: number;
    activeTrainers: number;
    trainees: number;
    activeTrainees: number;
    pendingApprovals: number;
    courses: number;
    activeCourses: number;
    enrollments: number;
    completedEnrollments: number;
    certificatesIssued: number;
    verifiedOfficers: number;
    divisionsCount: number;
  };
  rates: {
    completionRate: number | null;
    avgCompetencyScore: number | null;
    avgAssessmentScore: number | null;
    activeCoursesRate: number | null;
    verifiedOfficersRate: number | null;
  };
  monthlyEnrollments: AdminMonthlyEnrollmentPoint[];
  divisionStats: AdminDivisionMetric[];
  competencyDomainsCount: number;
  recentLogsCount: number;
}

export interface AssessmentOutcomeBreakdown {
  totalAttempts: number;
  passedCount: number;
  retakeNeededCount: number;
  notAttemptedCount: number;
  totalEligibleParticipants: number;
  passedPercent: number | null;
  retakeNeededPercent: number | null;
  notAttemptedPercent: number | null;
  avgScore: number | null;
  passRate: number | null;
}

export interface ParticipationHeatmapCell {
  weekIndex: number;
  weekLabel: string;
  dayIndex: number;
  dayLabel: string;
  count: number;
  intensity: 0 | 1 | 2 | 3;
}

export interface AdminCoursePerformanceRow {
  courseId: string;
  code: string;
  title: string;
  category: string;
  status: string;
  enrollments: number;
  completed: number;
  completionRate: number | null;
  avgScore: number | null;
  participationRate: number | null;
  rating: number | null;
}

export interface AdminAnalysisAnalytics {
  generatedAt: string;
  appliedFilters: AppliedAnalyticsFilters;
  filterOptions: {
    divisions: Array<{ id: string; name: string }>;
    courses: Array<{ id: string; title: string; code: string; category: string }>;
    subjects: string[];
  };
  kpis: {
    totalEnrollments: number;
    activeLearners: number;
    completedEnrollments: number;
    completionRate: number | null;
    avgAssessmentScore: number | null;
    assessmentPassRate: number | null;
    certificatesIssued: number;
    activeTrainers: number;
    totalFeedbackCount: number;
    avgFeedbackRating: number | null;
    enrollmentTrend: TrendDelta;
    completionTrend: TrendDelta;
  };
  monthlyEnrollments: Array<{
    month: string;
    year: number;
    enrollments: number;
    completions: number;
  }>;
  assessmentOutcomes: AssessmentOutcomeBreakdown;
  participationHeatmap: {
    weeks: string[];
    days: string[];
    cells: ParticipationHeatmapCell[];
    totalInteractions: number;
    peakCount: number;
  };
  coursePerformance: AdminCoursePerformanceRow[];
  divisionAnalysis: AdminDivisionMetric[];
  priorityHubs: AdminDivisionMetric[];
}

export interface TrainerDashboardAnalytics {
  generatedAt: string;
  trainerId: string;
  appliedFilters: AppliedAnalyticsFilters;
  totalCourses: number;
  activeCoursesCount: number;
  totalEnrolled: number;
  completedCount: number;
  avgCompletion: number | null;
  assessmentsCount: number;
  avgAssessmentScore: number | null;
  avgCourseRating: number | null;
  feedbackCount: number;
  uniqueTraineesCount: number;
  enrollmentTrend: TrendDelta;
  completionTrend: TrendDelta;
  monthlyTrends: Array<{
    month: string;
    enrolled: number;
    completed: number;
  }>;
  mentorshipCapacity: {
    totalAssignedTrainees: number;
    activeLearners: number;
    maxActiveTrainees: number;
    availableCapacity: number;
    learningActivitiesPending: number;
    learningActivitiesCompleted: number;
    traineesRequiringAttention: number;
  };
}

export interface TraineeDashboardAnalytics {
  generatedAt: string;
  traineeId: string;
  appliedFilters: AppliedAnalyticsFilters;
  overallCompletion: number | null;
  overallAvgScore: number | null;
  activeCourseCount: number;
  completedCourseCount: number;
  dueAssessmentsCount: number;
  nextAssessmentDeadline: string | null;
  certificatesCount: number;
  competencyAverage: number | null;
  competenciesCount: number;
  studyStreakDays: number;
  studyHoursThisWeek: number;
  weeklyStudyTargetHours: number;
  weeklyTargetProgressPercent: number | null;
  completionTrend: TrendDelta;
  scoreTrend: TrendDelta;
  learningVelocityTrend: TrendDelta;
  monthlyProgress: Array<{
    m: string;
    mod: number;
    score: string | null;
    scoreNum: number | null;
  }>;
  weeklyEngagement: Array<{
    d: string;
    h: number;
    topic: string;
  }>;
  assignedActivities: {
    total: number;
    pending: number;
    completed: number;
  };
}

function buildQueryString(filters?: AnalyticsFilterQuery): string {
  if (!filters) return '';
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== '' && val !== 'all_divisions' && val !== 'all_courses' && val !== 'all_subjects') {
      params.set(key, String(val).trim());
    }
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const analyticsApi = {
  async getAdminDashboard(filters?: AnalyticsFilterQuery): Promise<AdminDashboardAnalytics> {
    const res = await authFetch<AdminDashboardAnalytics>(
      `/analytics/admin-dashboard${buildQueryString(filters)}`,
    );
    return res.data!;
  },

  async getAdminAnalysis(filters?: AnalyticsFilterQuery): Promise<AdminAnalysisAnalytics> {
    const res = await authFetch<AdminAnalysisAnalytics>(
      `/analytics/admin-analysis${buildQueryString(filters)}`,
    );
    return res.data!;
  },

  async getTrainerDashboard(filters?: AnalyticsFilterQuery): Promise<TrainerDashboardAnalytics> {
    const res = await authFetch<TrainerDashboardAnalytics>(
      `/analytics/trainer-dashboard${buildQueryString(filters)}`,
    );
    return res.data!;
  },

  async getTraineeDashboard(filters?: AnalyticsFilterQuery): Promise<TraineeDashboardAnalytics> {
    const res = await authFetch<TraineeDashboardAnalytics>(
      `/analytics/trainee-dashboard${buildQueryString(filters)}`,
    );
    return res.data!;
  },
};
