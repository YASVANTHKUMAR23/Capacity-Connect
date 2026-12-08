import { AdminAnalysisAnalytics, AnalyticsFilterParams } from '../analytics.types';
import {
  calculateAverage,
  calculatePercentage,
  calculateRelativePercentChange,
  isWithinRange,
  resolveAnalyticsFilters,
} from '../calculations/math.utils';
import {
  buildAssessmentOutcomeBreakdown,
  buildCoursePerformanceRows,
  buildDivisionMetrics,
  buildMonthlyEnrollmentSeries,
  buildParticipationHeatmap,
  RawAttemptRecord,
  RawCourseRecord,
  RawEnrollmentRecord,
  RawFeedbackRecord,
} from '../calculations/metrics.calculator';
import { OrganizationSnapshot } from './admin-dashboard.builder';

export function buildAdminAnalysisAnalytics(
  snapshot: OrganizationSnapshot,
  filters?: AnalyticsFilterParams,
  now = new Date(),
): AdminAnalysisAnalytics {
  const { timeframe, start, end, appliedFilters } = resolveAnalyticsFilters(filters, now);

  // Build available filter options unconditionally from live database records
  const subjectSet = new Set<string>();
  for (const c of snapshot.courses) {
    if (c.category?.name) subjectSet.add(c.category.name);
    for (const cc of c.competencies) {
      if (cc.competency?.name) subjectSet.add(cc.competency.name);
    }
  }

  const filterOptions = {
    divisions: snapshot.divisions.map((d) => ({ id: d.id, name: d.name })),
    courses: snapshot.courses.map((c) => ({
      id: c.id,
      title: c.title,
      code: c.code,
      category: c.category?.name || 'General',
    })),
    subjects: Array.from(subjectSet).sort((a, b) => a.localeCompare(b)),
  };

  const filteredCourses = snapshot.courses.filter((c) => {
    if (appliedFilters.courseId && c.id !== appliedFilters.courseId) return false;
    if (appliedFilters.subject) {
      const target = appliedFilters.subject.toLowerCase();
      const catMatch = (c.category?.name || '').toLowerCase() === target;
      const compMatch = c.competencies.some((cc) => cc.competency.name.toLowerCase() === target);
      if (!catMatch && !compMatch) return false;
    }
    return true;
  });
  const allowedCourseIds = new Set(filteredCourses.map((c) => c.id));

  const normalizedDivisionFilter = appliedFilters.divisionId?.toLowerCase() || null;
  const matchesDivision = (divId?: string | null, divName?: string | null) => {
    if (!normalizedDivisionFilter) return true;
    return (
      (divId && divId.toLowerCase() === normalizedDivisionFilter) ||
      (divName && divName.toLowerCase() === normalizedDivisionFilter)
    );
  };

  const baseEnrollments: RawEnrollmentRecord[] = snapshot.enrollments
    .filter(
      (e) =>
        e.status !== 'DROPPED' &&
        allowedCourseIds.has(e.courseId) &&
        matchesDivision(e.user?.profile?.divisionId, e.user?.profile?.division?.name),
    )
    .map((e) => ({
      id: e.id,
      courseId: e.courseId,
      userId: e.userId,
      status: e.status,
      completionPercentage: e.completionPercentage,
      enrolledAt: e.enrolledAt,
      completedAt: e.completedAt,
      divisionId: e.user?.profile?.divisionId || null,
      divisionName: e.user?.profile?.division?.name || null,
    }));

  const filteredEnrollments = baseEnrollments.filter((e) => isWithinRange(e.enrolledAt, start, end));

  const baseAttempts: RawAttemptRecord[] = snapshot.attempts
    .filter(
      (a) =>
        (!a.assessment?.courseId || allowedCourseIds.has(a.assessment.courseId)) &&
        matchesDivision(a.user?.profile?.divisionId, null),
    )
    .map((a) => ({
      id: a.id,
      assessmentId: a.assessmentId,
      courseId: a.assessment?.courseId || null,
      userId: a.userId,
      percentage: a.percentage,
      passed: a.passed,
      gradingStatus: a.gradingStatus,
      submittedAt: a.submittedAt,
      divisionId: a.user?.profile?.divisionId || null,
    }));

  const filteredAttempts = baseAttempts.filter((a) => isWithinRange(a.submittedAt, start, end));

  const filteredFeedbacks: RawFeedbackRecord[] = snapshot.feedbacks.filter(
    (f: any) =>
      allowedCourseIds.has(f.courseId) &&
      isWithinRange(f.createdAt, start, end) &&
      matchesDivision(f.user?.profile?.divisionId, f.user?.profile?.division?.name),
  );

  // Compute prior period comparison for enrollment & completion trends
  let priorStart: Date;
  let priorEnd: Date;
  let currentStartForTrend: Date;
  const currentEndForTrend = end || now;
  if (start && currentEndForTrend) {
    const durationMs = Math.max(24 * 60 * 60 * 1000, currentEndForTrend.getTime() - start.getTime());
    currentStartForTrend = start;
    priorEnd = start;
    priorStart = new Date(start.getTime() - durationMs);
  } else {
    // Compare last 30 days vs previous 30 days when timeframe === 'all'
    currentStartForTrend = new Date(now);
    currentStartForTrend.setDate(currentStartForTrend.getDate() - 30);
    priorEnd = currentStartForTrend;
    priorStart = new Date(currentStartForTrend);
    priorStart.setDate(priorStart.getDate() - 30);
  }

  const currentPeriodEnrollments = baseEnrollments.filter(
    (e) => e.enrolledAt >= currentStartForTrend && e.enrolledAt <= currentEndForTrend,
  ).length;
  const priorPeriodEnrollments = baseEnrollments.filter(
    (e) => e.enrolledAt >= priorStart && e.enrolledAt < priorEnd,
  ).length;

  const currentPeriodCompletions = baseEnrollments.filter(
    (e) => e.completedAt && e.completedAt >= currentStartForTrend && e.completedAt <= currentEndForTrend,
  ).length;
  const priorPeriodCompletions = baseEnrollments.filter(
    (e) => e.completedAt && e.completedAt >= priorStart && e.completedAt < priorEnd,
  ).length;

  const completedEnrollmentsCount = filteredEnrollments.filter((e) => e.status === 'COMPLETED').length;
  const activeLearnerIds = new Set(filteredEnrollments.map((e) => e.userId));

  const assessmentOutcomes = buildAssessmentOutcomeBreakdown(filteredAttempts, filteredEnrollments);

  // Build real participation dates across StudyActivity, LessonProgress, CourseEnrollment, and AssessmentAttempt
  const userDivisionMap = new Map<string, { id: string | null; name: string | null }>();
  for (const u of snapshot.users) {
    userDivisionMap.set(u.id, {
      id: u.profile?.divisionId || null,
      name: u.profile?.division?.name || null,
    });
  }

  const participationUserDays = new Set<string>();
  const participationDates: Date[] = [];
  const recordParticipation = (userId: string, dt: Date) => {
    const dayKey = `${userId}::${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
    if (!participationUserDays.has(dayKey)) {
      participationUserDays.add(dayKey);
      participationDates.push(dt);
    }
  };
  const activeLessonLearnersByCourse = new Map<string, Set<string>>();

  for (const lp of snapshot.lessonProgress) {
    const courseId = lp.lesson?.module?.courseId;
    if (courseId && !allowedCourseIds.has(courseId)) continue;
    const div = userDivisionMap.get(lp.userId);
    if (!matchesDivision(div?.id, div?.name)) continue;
    const dt = lp.completedAt || lp.updatedAt;
    if (isWithinRange(dt, start, end)) {
      recordParticipation(lp.userId, dt);
      if (courseId) {
        if (!activeLessonLearnersByCourse.has(courseId)) {
          activeLessonLearnersByCourse.set(courseId, new Set<string>());
        }
        activeLessonLearnersByCourse.get(courseId)!.add(lp.userId);
      }
    }
  }

  if (!appliedFilters.courseId && !appliedFilters.subject) {
    for (const sa of snapshot.studyActivities) {
      const div = userDivisionMap.get(sa.userId);
      if (!matchesDivision(div?.id, div?.name)) continue;
      if (isWithinRange(sa.createdAt, start, end)) {
        recordParticipation(sa.userId, sa.createdAt);
      }
    }
  }

  for (const e of filteredEnrollments) {
    recordParticipation(e.userId, e.enrolledAt);
    if (e.completedAt) recordParticipation(e.userId, e.completedAt);
  }
  for (const a of filteredAttempts) {
    recordParticipation(a.userId, a.submittedAt);
  }

  const heatmapRefEnd = end && end < now ? end : now;
  const participationHeatmap = buildParticipationHeatmap(participationDates, heatmapRefEnd, 22);

  const rawCourses: RawCourseRecord[] = filteredCourses.map((c) => ({
    id: c.id,
    code: c.code,
    title: c.title,
    status: c.status,
    categoryName: c.category?.name || 'General',
  }));

  const coursePerformance = buildCoursePerformanceRows(
    rawCourses,
    filteredEnrollments,
    filteredAttempts,
    filteredFeedbacks,
    activeLessonLearnersByCourse,
  ).sort((a, b) => b.enrollments - a.enrollments);

  const trainees = snapshot.users
    .filter((u) => u.role === 'TRAINEE' && matchesDivision(u.profile?.divisionId, u.profile?.division?.name))
    .map((u) => ({
      userId: u.id,
      accountStatus: u.accountStatus,
      divisionId: u.profile?.divisionId || null,
    }));

  const filteredDivisions = snapshot.divisions.filter((d) => matchesDivision(d.id, d.name));
  const divisionAnalysis = buildDivisionMetrics(
    filteredDivisions,
    trainees,
    filteredEnrollments,
    filteredAttempts,
  );

  // Rank priority hubs purely by real metrics (completion rate / active enrollments)
  const priorityHubs = [...divisionAnalysis]
    .sort((a, b) => {
      const scoreA = a.completionRate ?? -1;
      const scoreB = b.completionRate ?? -1;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.enrollments - a.enrollments;
    })
    .slice(0, 4);

  const hasCourseOrSubjectFilter = Boolean(appliedFilters.courseId || appliedFilters.subject);
  const scopedTrainerIds = hasCourseOrSubjectFilter
    ? new Set<string>([
        ...filteredCourses.map((c: any) => c.authorId).filter(Boolean),
        ...filteredCourses.flatMap((c: any) => (c.trainers || []).map((t: any) => t.userId)),
      ])
    : null;

  const activeTrainers = snapshot.users.filter(
    (u) =>
      u.role === 'TRAINER' &&
      u.accountStatus === 'ACTIVE' &&
      matchesDivision(u.profile?.divisionId, u.profile?.division?.name) &&
      (!scopedTrainerIds || scopedTrainerIds.has(u.id)),
  ).length;

  const cohortTraineeIds = hasCourseOrSubjectFilter
    ? new Set(baseEnrollments.map((e) => e.userId))
    : null;

  const monthlySeries = buildMonthlyEnrollmentSeries(
    filteredEnrollments,
    timeframe === '1y' ? 12 : 6,
    now,
  ).map((m) => ({
    month: m.month,
    year: m.year,
    enrollments: m.enrolled,
    completions: m.completed,
  }));

  const filteredCertificates = (snapshot.certificates || []).filter(
    (cert) =>
      matchesDivision(cert.user?.profile?.divisionId, cert.user?.profile?.division?.name) &&
      isWithinRange(cert.createdAt, start, end) &&
      (!cohortTraineeIds || cohortTraineeIds.has(cert.userId)),
  );

  return {
    generatedAt: now.toISOString(),
    appliedFilters,
    filterOptions,
    kpis: {
      totalEnrollments: filteredEnrollments.length,
      activeLearners: activeLearnerIds.size,
      completedEnrollments: completedEnrollmentsCount,
      completionRate: calculatePercentage(completedEnrollmentsCount, filteredEnrollments.length, 1),
      avgAssessmentScore: assessmentOutcomes.avgScore,
      assessmentPassRate: assessmentOutcomes.passRate,
      certificatesIssued: filteredCertificates.length,
      activeTrainers,
      totalFeedbackCount: filteredFeedbacks.length,
      avgFeedbackRating: calculateAverage(
        filteredFeedbacks.map((f) => f.rating),
        1,
      ),
      enrollmentTrend: calculateRelativePercentChange(currentPeriodEnrollments, priorPeriodEnrollments),
      completionTrend: calculateRelativePercentChange(currentPeriodCompletions, priorPeriodCompletions),
    },
    monthlyEnrollments: monthlySeries,
    assessmentOutcomes,
    participationHeatmap,
    coursePerformance,
    divisionAnalysis,
    priorityHubs,
  };
}
