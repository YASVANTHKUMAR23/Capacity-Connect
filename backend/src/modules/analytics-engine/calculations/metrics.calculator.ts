import {
  AdminCoursePerformanceRow,
  AdminDivisionMetric,
  AdminMonthlyEnrollmentPoint,
  AssessmentOutcomeBreakdown,
  ParticipationHeatmapCell,
} from '../analytics.types';
import {
  calculateAverage,
  calculatePercentage,
  calculateRoundedPercentage,
  isWithinRange,
  roundTo,
} from './math.utils';

export interface RawEnrollmentRecord {
  id: string;
  courseId: string;
  userId: string;
  status: string;
  completionPercentage: number;
  enrolledAt: Date;
  completedAt: Date | null;
  divisionId: string | null;
  divisionName: string | null;
}

export interface RawAttemptRecord {
  id: string;
  assessmentId: string;
  courseId: string | null;
  userId: string;
  percentage: number;
  passed: boolean;
  gradingStatus: string;
  submittedAt: Date;
  divisionId: string | null;
}

export interface RawCourseRecord {
  id: string;
  code: string;
  title: string;
  status: string;
  categoryName: string;
}

export interface RawFeedbackRecord {
  id: string;
  courseId: string;
  rating: number;
  createdAt: Date;
}

export interface RawDivisionRecord {
  id: string;
  name: string;
  zone: string | null;
  color: string | null;
}

export function buildMonthlyEnrollmentSeries(
  enrollments: RawEnrollmentRecord[],
  monthsCount = 6,
  now = new Date(),
): AdminMonthlyEnrollmentPoint[] {
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const activeEnrollments = enrollments.filter((e) => e.status !== 'DROPPED');
  const points: AdminMonthlyEnrollmentPoint[] = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const enrolled = activeEnrollments.filter((e) => e.enrolledAt >= start && e.enrolledAt < end).length;
    const completed = activeEnrollments.filter(
      (e) => e.completedAt && e.completedAt >= start && e.completedAt < end,
    ).length;

    points.push({
      month: monthNames[start.getMonth()],
      year: start.getFullYear(),
      enrolled,
      completed,
      inProgress: Math.max(0, enrolled - completed),
    });
  }

  return points;
}

export function buildAssessmentOutcomeBreakdown(
  attempts: RawAttemptRecord[],
  activeEnrollments: RawEnrollmentRecord[],
): AssessmentOutcomeBreakdown {
  // Exclude IN_PROGRESS attempts from outcome classification
  const completedAttempts = attempts.filter((a) => a.gradingStatus !== 'IN_PROGRESS');

  // Deduplicate to latest completed attempt per (userId, assessmentId)
  const latestByUserAssessment = new Map<string, RawAttemptRecord>();
  for (const attempt of completedAttempts) {
    const key = `${attempt.userId}::${attempt.assessmentId || 'default'}`;
    const prev = latestByUserAssessment.get(key);
    if (!prev || attempt.submittedAt.getTime() >= prev.submittedAt.getTime()) {
      latestByUserAssessment.set(key, attempt);
    }
  }

  // Group latest attempts per trainee so each trainee is classified at most once
  const attemptsByUser = new Map<string, RawAttemptRecord[]>();
  for (const attempt of latestByUserAssessment.values()) {
    const list = attemptsByUser.get(attempt.userId) ?? [];
    list.push(attempt);
    attemptsByUser.set(attempt.userId, list);
  }

  const eligibleUserIds = new Set<string>(
    activeEnrollments.filter((e) => e.status !== 'DROPPED').map((e) => e.userId),
  );
  for (const attempt of attempts) {
    eligibleUserIds.add(attempt.userId);
  }

  let passedCount = 0;
  let retakeNeededCount = 0;
  let notAttemptedCount = 0;
  const classifiedScores: number[] = [];

  for (const uid of eligibleUserIds) {
    const userLatestAttempts = attemptsByUser.get(uid);
    if (!userLatestAttempts || userLatestAttempts.length === 0) {
      notAttemptedCount += 1;
      continue;
    }

    // Use the latest completed attempt for classification
    const sorted = [...userLatestAttempts].sort(
      (a, b) => b.submittedAt.getTime() - a.submittedAt.getTime(),
    );
    const latest = sorted[0];
    classifiedScores.push(latest.percentage);
    if (latest.passed) {
      passedCount += 1;
    } else {
      retakeNeededCount += 1;
    }
  }

  const totalEligibleParticipants = eligibleUserIds.size;
  const attemptedParticipantsCount = passedCount + retakeNeededCount;

  return {
    totalAttempts: completedAttempts.length,
    passedCount,
    retakeNeededCount,
    notAttemptedCount,
    totalEligibleParticipants,
    passedPercent: calculateRoundedPercentage(passedCount, totalEligibleParticipants),
    retakeNeededPercent: calculateRoundedPercentage(retakeNeededCount, totalEligibleParticipants),
    notAttemptedPercent: calculateRoundedPercentage(notAttemptedCount, totalEligibleParticipants),
    avgScore: calculateAverage(classifiedScores, 1),
    passRate: calculatePercentage(passedCount, attemptedParticipantsCount, 1),
  };
}

export function buildParticipationHeatmap(
  activityDates: Date[],
  now = new Date(),
  weeksCount = 5,
): {
  weeks: string[];
  days: string[];
  cells: ParticipationHeatmapCell[];
  totalInteractions: number;
  peakCount: number;
} {
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const endDay = new Date(now);
  endDay.setHours(23, 59, 59, 999);

  // Align window start to Monday `weeksCount - 1` weeks before the current week's Monday
  const jsDay = endDay.getDay(); // 0=Sun..6=Sat
  const offsetToMonday = jsDay === 0 ? 6 : jsDay - 1;
  const currentWeekMonday = new Date(endDay);
  currentWeekMonday.setDate(endDay.getDate() - offsetToMonday);
  currentWeekMonday.setHours(0, 0, 0, 0);

  const windowStart = new Date(currentWeekMonday);
  windowStart.setDate(currentWeekMonday.getDate() - (weeksCount - 1) * 7);

  const counts = new Map<string, number>();
  let totalInteractions = 0;

  for (const dt of activityDates) {
    if (dt < windowStart || dt > endDay) continue;
    const diffDays = Math.floor((dt.getTime() - windowStart.getTime()) / (1000 * 60 * 60 * 24));
    const weekIndex = Math.floor(diffDays / 7);
    const dayIndex = diffDays % 7;
    if (weekIndex >= 0 && weekIndex < weeksCount && dayIndex >= 0 && dayIndex < 7) {
      const key = `${weekIndex}:${dayIndex}`;
      counts.set(key, (counts.get(key) || 0) + 1);
      totalInteractions += 1;
    }
  }

  let peakCount = 0;
  for (const val of counts.values()) {
    if (val > peakCount) peakCount = val;
  }

  const weeks = Array.from({ length: weeksCount }, (_, w) => `W${w + 1}`);
  const cells: ParticipationHeatmapCell[] = [];

  for (let weekIndex = 0; weekIndex < weeksCount; weekIndex++) {
    for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
      const count = counts.get(`${weekIndex}:${dayIndex}`) || 0;
      let intensity: 0 | 1 | 2 | 3 = 0;
      if (count > 0 && peakCount > 0) {
        const ratio = count / peakCount;
        if (ratio >= 0.67) intensity = 3;
        else if (ratio >= 0.34) intensity = 2;
        else intensity = 1;
      }
      cells.push({
        weekIndex,
        weekLabel: weeks[weekIndex],
        dayIndex,
        dayLabel: dayNames[dayIndex],
        count,
        intensity,
      });
    }
  }

  return {
    weeks,
    days: dayNames,
    cells,
    totalInteractions,
    peakCount,
  };
}

export function buildCoursePerformanceRows(
  courses: RawCourseRecord[],
  enrollments: RawEnrollmentRecord[],
  attempts: RawAttemptRecord[],
  feedbacks: RawFeedbackRecord[],
  activeLessonLearnersByCourse: Map<string, Set<string>>,
): AdminCoursePerformanceRow[] {
  return courses.map((course) => {
    const courseEnrollments = enrollments.filter(
      (e) => e.courseId === course.id && e.status !== 'DROPPED',
    );
    const totalEnrolled = courseEnrollments.length;
    const completed = courseEnrollments.filter((e) => e.status === 'COMPLETED').length;

    // Completion rate from real enrollment records (average progress or completed ratio when available)
    const completionRate =
      totalEnrolled > 0
        ? calculateAverage(
            courseEnrollments.map((e) => e.completionPercentage),
            0,
          )
        : null;

    const courseAttempts = attempts.filter(
      (a) => a.courseId === course.id && a.gradingStatus !== 'IN_PROGRESS',
    );
    const avgScore = calculateAverage(
      courseAttempts.map((a) => a.percentage),
      0,
    );

    // Participation rate = distinct enrolled learners who attempted an assessment OR completed lessons / enrolled count
    const participatingUsers = new Set<string>();
    const enrolledIds = new Set(courseEnrollments.map((e) => e.userId));
    for (const e of courseEnrollments) {
      if ((e.completionPercentage || 0) > 0) participatingUsers.add(e.userId);
    }
    for (const a of courseAttempts) {
      if (enrolledIds.has(a.userId)) participatingUsers.add(a.userId);
    }
    const lessonUsers = activeLessonLearnersByCourse.get(course.id);
    if (lessonUsers) {
      for (const uid of lessonUsers) {
        if (enrolledIds.has(uid)) participatingUsers.add(uid);
      }
    }
    const participationRate = calculateRoundedPercentage(participatingUsers.size, totalEnrolled);

    const courseFeedback = feedbacks.filter((f) => f.courseId === course.id);
    const rating = calculateAverage(
      courseFeedback.map((f) => f.rating),
      1,
    );

    return {
      courseId: course.id,
      code: course.code,
      title: course.title,
      category: course.categoryName,
      status: course.status,
      enrollments: totalEnrolled,
      completed,
      completionRate,
      avgScore,
      participationRate,
      rating,
    };
  });
}

export function buildDivisionMetrics(
  divisions: RawDivisionRecord[],
  trainees: Array<{ userId: string; accountStatus: string; divisionId: string | null }>,
  enrollments: RawEnrollmentRecord[],
  attempts: RawAttemptRecord[],
): AdminDivisionMetric[] {
  const palette = ['#4850e5', '#2a30a8', '#8d92f2', '#c8cbfd', '#6366f1', '#3b82f6'];
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const sixtyDaysAgo = new Date();
  sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

  return divisions.map((div, index) => {
    const divTrainees = trainees.filter((t) => t.divisionId === div.id);
    const activeTrainees = divTrainees.filter((t) => t.accountStatus === 'ACTIVE').length;
    const divEnrollments = enrollments.filter((e) => e.divisionId === div.id && e.status !== 'DROPPED');
    const completions = divEnrollments.filter((e) => e.status === 'COMPLETED').length;
    const completionRate = calculateRoundedPercentage(completions, divEnrollments.length);

    const divAttempts = attempts.filter(
      (a) => a.divisionId === div.id && a.gradingStatus !== 'IN_PROGRESS',
    );
    const avgScore = calculateAverage(
      divAttempts.map((a) => a.percentage),
      0,
    );

    const recentEnrollments = divEnrollments.filter((e) => isWithinRange(e.enrolledAt, thirtyDaysAgo, null)).length;
    const priorEnrollments = divEnrollments.filter(
      (e) => e.enrolledAt >= sixtyDaysAgo && e.enrolledAt < thirtyDaysAgo,
    ).length;

    let change = '0%';
    let isPositive = true;
    if (priorEnrollments > 0) {
      const pctDiff = roundTo(((recentEnrollments - priorEnrollments) / priorEnrollments) * 100, 0);
      change = `${pctDiff >= 0 ? '+' : ''}${pctDiff}%`;
      isPositive = pctDiff >= 0;
    } else if (recentEnrollments > 0) {
      change = `+${recentEnrollments}`;
      isPositive = true;
    }

    return {
      id: div.id,
      name: div.name,
      zone: div.zone || 'IMD',
      color: div.color || palette[index % palette.length],
      count: divTrainees.length,
      activeTrainees,
      enrollments: divEnrollments.length,
      completions,
      completionRate,
      avgScore,
      change,
      isPositive,
    };
  });
}
