import { AnalyticsFilterParams, TrainerDashboardAnalytics } from '../analytics.types';
import { AnalyticsRepository } from '../analytics.repository';
import {
  calculateAverage,
  calculateRelativePercentChange,
  calculateTrendDelta,
  isWithinRange,
  resolveAnalyticsFilters,
} from '../calculations/math.utils';

export type TrainerSnapshot = Awaited<ReturnType<AnalyticsRepository['getTrainerSnapshot']>>;

export function buildTrainerDashboardAnalytics(
  trainerId: string,
  snapshot: TrainerSnapshot,
  filters?: AnalyticsFilterParams,
  now = new Date(),
): TrainerDashboardAnalytics {
  const { start, end, appliedFilters } = resolveAnalyticsFilters(filters, now);

  const allowedCourseIds = new Set(
    snapshot.ownedCourses
      .filter((c) => {
        if (appliedFilters.courseId && c.id !== appliedFilters.courseId) return false;
        if (
          appliedFilters.subject &&
          (c.category?.name || '').toLowerCase() !== appliedFilters.subject.toLowerCase()
        ) {
          return false;
        }
        return true;
      })
      .map((c) => c.id),
  );

  const activeEnrollments = snapshot.enrollments.filter(
    (e) =>
      e.status !== 'DROPPED' &&
      allowedCourseIds.has(e.courseId) &&
      isWithinRange(e.enrolledAt, start, end),
  );

  const completedCount = activeEnrollments.filter((e) => e.status === 'COMPLETED').length;
  const avgCompletion = calculateAverage(
    activeEnrollments.map((e) => e.completionPercentage),
    0,
  );

  const completedAttempts = snapshot.attempts.filter(
    (a) =>
      a.gradingStatus !== 'IN_PROGRESS' &&
      (!a.assessment?.courseId || allowedCourseIds.has(a.assessment.courseId)) &&
      isWithinRange(a.submittedAt, start, end),
  );

  const avgAssessmentScore = calculateAverage(
    completedAttempts.map((a) => a.percentage),
    0,
  );

  const filteredFeedbacks = snapshot.feedbacks.filter(
    (f) => allowedCourseIds.has(f.courseId) && isWithinRange(f.createdAt, start, end),
  );
  const avgCourseRating = calculateAverage(
    filteredFeedbacks.map((f) => f.rating),
    1,
  );

  const uniqueTrainees = new Set(activeEnrollments.map((e) => e.userId));

  // Real 6-month trend data — ZERO synthetic Math.max(12, ...) or Math.max(4, ...) fallbacks!
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyTrends: Array<{ month: string; enrolled: number; completed: number }> = [];

  for (let i = 5; i >= 0; i--) {
    const mStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);

    const mEnrolled = activeEnrollments.filter(
      (e) => e.enrolledAt >= mStart && e.enrolledAt < mEnd,
    ).length;

    const mCompleted = activeEnrollments.filter(
      (e) => e.completedAt && e.completedAt >= mStart && e.completedAt < mEnd,
    ).length;

    monthlyTrends.push({
      month: monthNames[mStart.getMonth()],
      enrolled: mEnrolled,
      completed: mCompleted,
    });
  }

  const latestMonth = monthlyTrends[monthlyTrends.length - 1];
  const prevMonth = monthlyTrends[monthlyTrends.length - 2];
  const enrollmentTrend = calculateRelativePercentChange(
    latestMonth?.enrolled || 0,
    prevMonth?.enrolled || 0,
  );

  const latestRate =
    latestMonth && latestMonth.enrolled > 0
      ? (latestMonth.completed / latestMonth.enrolled) * 100
      : null;
  const prevRate =
    prevMonth && prevMonth.enrolled > 0 ? (prevMonth.completed / prevMonth.enrolled) * 100 : null;
  const completionTrend = calculateTrendDelta(latestRate, prevRate, '%');

  const filteredCourses = snapshot.ownedCourses.filter((c) => allowedCourseIds.has(c.id));
  const activeCoursesCount = filteredCourses.filter((c) => c.status === 'ACTIVE').length;

  const assignedTraineeIds = new Set(snapshot.assignments.map((a) => a.traineeId));
  const maxActiveTrainees = snapshot.maxActiveTrainees || 10;
  const availableCapacity = Math.max(0, maxActiveTrainees - assignedTraineeIds.size);

  const learningActivitiesPending = snapshot.activities.filter((a) => a.status !== 'COMPLETED').length;
  const learningActivitiesCompleted = snapshot.activities.filter((a) => a.status === 'COMPLETED').length;

  const traineesRequiringAttention = new Set(
    activeEnrollments
      .filter((e) => e.completionPercentage < 50 && e.status !== 'COMPLETED')
      .map((e) => e.userId),
  ).size;

  return {
    generatedAt: now.toISOString(),
    trainerId,
    appliedFilters,
    totalCourses: filteredCourses.length,
    activeCoursesCount,
    totalEnrolled: activeEnrollments.length,
    completedCount,
    avgCompletion,
    assessmentsCount: snapshot.assessments.filter(
      (a) => !a.courseId || allowedCourseIds.has(a.courseId),
    ).length,
    avgAssessmentScore,
    avgCourseRating,
    feedbackCount: filteredFeedbacks.length,
    uniqueTraineesCount: uniqueTrainees.size,
    enrollmentTrend,
    completionTrend,
    monthlyTrends,
    mentorshipCapacity: {
      totalAssignedTrainees: assignedTraineeIds.size,
      activeLearners: uniqueTrainees.size,
      maxActiveTrainees,
      availableCapacity,
      learningActivitiesPending,
      learningActivitiesCompleted,
      traineesRequiringAttention,
    },
  };
}
