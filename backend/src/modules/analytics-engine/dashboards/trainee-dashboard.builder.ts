import { AnalyticsFilterParams, TraineeDashboardAnalytics } from '../analytics.types';
import { AnalyticsRepository } from '../analytics.repository';
import {
  calculateAverage,
  calculatePercentage,
  calculateRelativePercentChange,
  calculateTrendDelta,
  computeConsecutiveStudyStreak,
  isWithinRange,
  resolveAnalyticsFilters,
  roundTo,
} from '../calculations/math.utils';

export type TraineeSnapshot = Awaited<ReturnType<AnalyticsRepository['getTraineeSnapshot']>>;

export function buildTraineeDashboardAnalytics(
  traineeId: string,
  snapshot: TraineeSnapshot,
  filters?: AnalyticsFilterParams,
  now = new Date(),
): TraineeDashboardAnalytics {
  const { start, end, appliedFilters } = resolveAnalyticsFilters(filters, now);

  const activeEnrollments = snapshot.enrollments.filter(
    (e) =>
      e.status !== 'DROPPED' &&
      (!appliedFilters.courseId || e.courseId === appliedFilters.courseId) &&
      isWithinRange(e.enrolledAt, start, end),
  );

  const overallCompletion = calculateAverage(
    activeEnrollments.map((e) => e.completionPercentage),
    0,
  );
  const activeCourseCount = activeEnrollments.filter((e) => e.status === 'ENROLLED').length;
  const completedCourseCount = activeEnrollments.filter((e) => e.status === 'COMPLETED').length;

  const completedAttempts = snapshot.attempts.filter(
    (a) => a.gradingStatus !== 'IN_PROGRESS' && isWithinRange(a.submittedAt, start, end),
  );
  const overallAvgScore = calculateAverage(
    completedAttempts.map((a) => a.percentage),
    0,
  );

  // Upcoming/unattempted published assessments in enrolled courses
  const attemptedAssessmentIds = new Set(completedAttempts.map((a) => a.assessmentId));
  const pendingAssessments = snapshot.allCourseAssessments.filter(
    (a) => !attemptedAssessmentIds.has(a.id),
  );
  const upcomingDeadlines = pendingAssessments
    .map((a) => a.deadline)
    .filter((d): d is Date => d !== null && d >= now)
    .sort((a, b) => a.getTime() - b.getTime());

  const competencyAverage = calculateAverage(
    snapshot.competencyScores.map((c) => c.score),
    0,
  );

  // Real consecutive study streak across StudyActivity + LessonProgress + AssessmentAttempt timestamps
  const streakActivityDates: Date[] = [
    ...snapshot.studyActivities.map((s) => s.createdAt),
    ...snapshot.lessonProgress.map((lp) => lp.completedAt || lp.updatedAt),
    ...snapshot.attempts.filter((a) => a.gradingStatus !== 'IN_PROGRESS').map((a) => a.submittedAt),
  ];
  const studyStreakDays = computeConsecutiveStudyStreak(streakActivityDates, now);

  // 6-month learning progress (real module completions + real attempt score averages, null when 0 attempts)
  const monthStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyProgress = Array.from({ length: 6 }, (_, index) => {
    const mStart = new Date(monthStart.getFullYear(), monthStart.getMonth() + index, 1);
    const mEnd = new Date(mStart.getFullYear(), mStart.getMonth() + 1, 1);
    const lessonCount = snapshot.lessonProgress.filter((row) => {
      const dt = row.completedAt || row.updatedAt;
      return dt >= mStart && dt < mEnd;
    }).length;
    const monthAttempts = completedAttempts.filter(
      (row) => row.submittedAt >= mStart && row.submittedAt < mEnd,
    );
    const scoreNum = calculateAverage(
      monthAttempts.map((row) => row.percentage),
      0,
    );
    return {
      m: monthNames[mStart.getMonth()],
      mod: lessonCount,
      score: scoreNum !== null ? `${scoreNum}%` : null,
      scoreNum,
    };
  });

  // Real 7-day weekly engagement
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weeklyEngagement = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    const day = weekdays[date.getDay()];
    const daily = snapshot.studyActivities.filter(
      (activity) => activity.createdAt.toDateString() === date.toDateString(),
    );
    return {
      d: day,
      h: roundTo(
        daily.reduce((sum, activity) => sum + activity.hours, 0),
        1,
      ),
      topic: daily[daily.length - 1]?.topic || '',
    };
  });

  const studyHoursThisWeek = roundTo(
    weeklyEngagement.reduce((sum, d) => sum + d.h, 0),
    1,
  );
  const weeklyStudyTargetHours = 12;
  const weeklyTargetProgressPercent = calculatePercentage(
    studyHoursThisWeek,
    weeklyStudyTargetHours,
    0,
  );

  // Real trends computed from actual attempts and module completions
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(now.getDate() - 30);
  const sixtyDaysAgo = new Date(now);
  sixtyDaysAgo.setDate(now.getDate() - 60);

  const recentAttempts = completedAttempts.filter((a) => a.submittedAt >= thirtyDaysAgo);
  const priorAttempts = completedAttempts.filter(
    (a) => a.submittedAt >= sixtyDaysAgo && a.submittedAt < thirtyDaysAgo,
  );
  const scoreTrend = calculateTrendDelta(
    calculateAverage(recentAttempts.map((a) => a.percentage), 1),
    calculateAverage(priorAttempts.map((a) => a.percentage), 1),
    '%',
  );

  const recentCompletedModules = monthlyProgress[monthlyProgress.length - 1]?.mod || 0;
  const priorCompletedModules = monthlyProgress[monthlyProgress.length - 2]?.mod || 0;
  const learningVelocityTrend = calculateRelativePercentChange(
    recentCompletedModules,
    priorCompletedModules,
  );

  const currentPeriodCompleted = activeEnrollments.filter(
    (e) => e.completedAt && e.completedAt >= thirtyDaysAgo,
  ).length;
  const priorPeriodCompleted = activeEnrollments.filter(
    (e) => e.completedAt && e.completedAt >= sixtyDaysAgo && e.completedAt < thirtyDaysAgo,
  ).length;
  const completionTrend = calculateRelativePercentChange(
    currentPeriodCompleted,
    priorPeriodCompleted,
  );

  const completedAssigned = snapshot.assignedActivities.filter((a) => a.status === 'COMPLETED').length;

  return {
    generatedAt: now.toISOString(),
    traineeId,
    appliedFilters,
    overallCompletion,
    overallAvgScore,
    activeCourseCount,
    completedCourseCount,
    dueAssessmentsCount: pendingAssessments.length,
    nextAssessmentDeadline: upcomingDeadlines[0] ? upcomingDeadlines[0].toISOString() : null,
    certificatesCount: snapshot.certificatesCount,
    competencyAverage,
    competenciesCount: snapshot.competencyScores.length,
    studyStreakDays,
    studyHoursThisWeek,
    weeklyStudyTargetHours,
    weeklyTargetProgressPercent,
    completionTrend,
    scoreTrend,
    learningVelocityTrend,
    monthlyProgress,
    weeklyEngagement,
    assignedActivities: {
      total: snapshot.assignedActivities.length,
      pending: snapshot.assignedActivities.length - completedAssigned,
      completed: completedAssigned,
    },
  };
}
