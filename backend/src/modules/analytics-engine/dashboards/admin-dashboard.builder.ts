import { AdminDashboardAnalytics, AnalyticsFilterParams } from '../analytics.types';
import { AnalyticsRepository } from '../analytics.repository';
import {
  calculateAverage,
  calculatePercentage,
  isWithinRange,
  resolveAnalyticsFilters,
} from '../calculations/math.utils';
import {
  buildDivisionMetrics,
  buildMonthlyEnrollmentSeries,
  RawAttemptRecord,
  RawEnrollmentRecord,
} from '../calculations/metrics.calculator';

export type OrganizationSnapshot = Awaited<ReturnType<AnalyticsRepository['getOrganizationSnapshot']>>;

export function buildAdminDashboardAnalytics(
  snapshot: OrganizationSnapshot,
  filters?: AnalyticsFilterParams,
  now = new Date(),
): AdminDashboardAnalytics {
  const { start, end, appliedFilters } = resolveAnalyticsFilters(filters, now);

  const allowedCourseIds = new Set<string>(
    snapshot.courses
      .filter((c) => {
        if (appliedFilters.courseId && c.id !== appliedFilters.courseId) return false;
        if (appliedFilters.subject) {
          const target = appliedFilters.subject.toLowerCase();
          const catMatch = (c.category?.name || '').toLowerCase() === target;
          const compMatch = c.competencies.some((cc) => cc.competency.name.toLowerCase() === target);
          if (!catMatch && !compMatch) return false;
        }
        return true;
      })
      .map((c) => c.id),
  );

  const normalizedDivisionFilter = appliedFilters.divisionId?.toLowerCase() || null;
  const matchesDivision = (divId?: string | null, divName?: string | null) => {
    if (!normalizedDivisionFilter) return true;
    return (
      (divId && divId.toLowerCase() === normalizedDivisionFilter) ||
      (divName && divName.toLowerCase() === normalizedDivisionFilter)
    );
  };

  const mappedEnrollments: RawEnrollmentRecord[] = snapshot.enrollments
    .filter(
      (e) =>
        e.status !== 'DROPPED' &&
        allowedCourseIds.has(e.courseId) &&
        matchesDivision(e.user?.profile?.divisionId, e.user?.profile?.division?.name) &&
        isWithinRange(e.enrolledAt, start, end),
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

  const mappedAttempts: RawAttemptRecord[] = snapshot.attempts
    .filter(
      (a) =>
        (!a.assessment?.courseId || allowedCourseIds.has(a.assessment.courseId)) &&
        matchesDivision(a.user?.profile?.divisionId, null) &&
        isWithinRange(a.submittedAt, start, end),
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

  const filteredUsers = snapshot.users.filter((u) =>
    matchesDivision(u.profile?.divisionId, u.profile?.division?.name),
  );
  const trainers = filteredUsers.filter((u) => u.role === 'TRAINER');
  const trainees = filteredUsers.filter((u) => u.role === 'TRAINEE');

  const activeUsers = filteredUsers.filter((u) => u.accountStatus === 'ACTIVE').length;
  const activeTrainers = trainers.filter((u) => u.accountStatus === 'ACTIVE').length;
  const activeTrainees = trainees.filter((u) => u.accountStatus === 'ACTIVE').length;
  const pendingApprovals = filteredUsers.filter((u) => u.accountStatus === 'PENDING_APPROVAL').length;

  const filteredCourses = snapshot.courses.filter((c) => allowedCourseIds.has(c.id));
  const activeCourses = filteredCourses.filter((c) => c.status === 'ACTIVE').length;
  const completedEnrollments = mappedEnrollments.filter((e) => e.status === 'COMPLETED').length;

  const completedAttempts = mappedAttempts.filter((a) => a.gradingStatus !== 'IN_PROGRESS');
  const avgAssessmentScore = calculateAverage(
    completedAttempts.map((a) => a.percentage),
    1,
  );
  const avgCompetencyScore = calculateAverage(
    snapshot.competencyScores.map((s) => s.score),
    1,
  );

  const monthsCount = appliedFilters.timeframe === '1y' ? 12 : 6;
  const monthlyEnrollments = buildMonthlyEnrollmentSeries(mappedEnrollments, monthsCount, now);

  const divisionTrainees = trainees.map((t) => ({
    userId: t.id,
    accountStatus: t.accountStatus,
    divisionId: t.profile?.divisionId || null,
  }));
  const filteredDivisions = snapshot.divisions.filter((d) => matchesDivision(d.id, d.name));
  const divisionStats = buildDivisionMetrics(
    filteredDivisions,
    divisionTrainees,
    mappedEnrollments,
    mappedAttempts,
  );

  const filteredCertificates = (snapshot.certificates || []).filter(
    (cert) =>
      matchesDivision(cert.user?.profile?.divisionId, cert.user?.profile?.division?.name) &&
      isWithinRange(cert.createdAt, start, end),
  );

  return {
    generatedAt: now.toISOString(),
    appliedFilters,
    totals: {
      users: filteredUsers.length,
      activeUsers,
      trainers: trainers.length,
      activeTrainers,
      trainees: trainees.length,
      activeTrainees,
      pendingApprovals,
      courses: filteredCourses.length,
      activeCourses,
      enrollments: mappedEnrollments.length,
      completedEnrollments,
      certificatesIssued: filteredCertificates.length,
      verifiedOfficers: snapshot.approvedDigilockerUsersCount,
      divisionsCount: filteredDivisions.length,
    },
    rates: {
      completionRate: calculatePercentage(completedEnrollments, mappedEnrollments.length, 1),
      avgCompetencyScore,
      avgAssessmentScore,
      activeCoursesRate: calculatePercentage(activeCourses, filteredCourses.length, 1),
      verifiedOfficersRate: calculatePercentage(snapshot.approvedDigilockerUsersCount, trainees.length, 1),
    },
    monthlyEnrollments,
    divisionStats,
    competencyDomainsCount: snapshot.competenciesCount,
    recentLogsCount: snapshot.auditLogsCount,
  };
}
