import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/interfaces/auth.interface';
import { AnalyticsEngineController } from './analytics-engine.controller';
import { AnalyticsEngineService } from './analytics-engine.service';
import {
  calculateAverage,
  calculatePercentage,
  computeConsecutiveStudyStreak,
  resolveAnalyticsFilters,
} from './calculations/math.utils';
import { buildAdminAnalysisAnalytics } from './dashboards/admin-analysis.builder';
import { buildAdminDashboardAnalytics } from './dashboards/admin-dashboard.builder';
import { buildAssessmentOutcomeBreakdown } from './calculations/metrics.calculator';
import { buildTraineeDashboardAnalytics } from './dashboards/trainee-dashboard.builder';
import { buildTrainerDashboardAnalytics } from './dashboards/trainer-dashboard.builder';

describe('AnalyticsEngine Module & Real Calculations', () => {
  describe('Safe Mathematical Utilities', () => {
    it('returns null when denominator is zero or values are empty (never fake 50/65/70 defaults)', () => {
      expect(calculatePercentage(5, 0)).toBeNull();
      expect(calculatePercentage(0, 0)).toBeNull();
      expect(calculateAverage([])).toBeNull();
      expect(calculateAverage([null, undefined, Number.NaN])).toBeNull();
      expect(calculatePercentage(3, 4, 1)).toBe(75);
      expect(calculatePercentage(2, 3)).toBe(66.67);
      expect(calculateAverage([80, 90, null], 1)).toBe(85);
    });

    it('validates custom date ranges and rejects inverted or invalid dates', () => {
      expect(() =>
        resolveAnalyticsFilters({ startDate: 'not-a-date' }),
      ).toThrow(BadRequestException);

      expect(() =>
        resolveAnalyticsFilters({ startDate: '2026-12-10', endDate: '2026-12-01' }),
      ).toThrow(BadRequestException);

      const resolved = resolveAnalyticsFilters({
        startDate: '2026-12-01',
        endDate: '2026-12-08',
      });
      expect(resolved.timeframe).toBe('custom');
      expect(resolved.appliedFilters.startDate).toBe('2026-12-01T00:00:00.000Z');
      expect(resolved.appliedFilters.endDate).toBe('2026-12-08T23:59:59.999Z');
    });

    it('computes real consecutive study streaks accurately', () => {
      const ref = new Date('2026-12-08T10:00:00Z');
      expect(computeConsecutiveStudyStreak([], ref)).toBe(0);
      expect(
        computeConsecutiveStudyStreak(
          [
            new Date('2026-12-08T08:00:00Z'),
            new Date('2026-12-07T09:00:00Z'),
            new Date('2026-12-06T12:00:00Z'),
            new Date('2026-12-04T12:00:00Z'),
          ],
          ref,
        ),
      ).toBe(3);
    });
  });

  describe('Admin Analysis Filtering & Honest Empty Handling', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    const makeOrgSnapshot = () => ({
      divisions: [
        { id: 'div-delhi', name: 'Delhi HQ', zone: 'North', color: '#1f5eff' },
        { id: 'div-pune', name: 'Pune', zone: 'West', color: '#6366f1' },
      ],
      users: [
        {
          id: 'tr-1',
          role: 'TRAINER',
          accountStatus: 'ACTIVE',
          profile: { divisionId: 'div-delhi', division: { name: 'Delhi HQ' } },
        },
        {
          id: 'te-1',
          role: 'TRAINEE',
          accountStatus: 'ACTIVE',
          profile: { divisionId: 'div-delhi', division: { name: 'Delhi HQ' } },
        },
        {
          id: 'te-2',
          role: 'TRAINEE',
          accountStatus: 'ACTIVE',
          profile: { divisionId: 'div-pune', division: { name: 'Pune' } },
        },
      ],
      courses: [
        {
          id: 'c-radar',
          code: 'RAD101',
          title: 'Radar Basics',
          status: 'ACTIVE',
          category: { name: 'Radar' },
          competencies: [{ competency: { name: 'Radar Meteorology' } }],
        },
        {
          id: 'c-nwp',
          code: 'NWP201',
          title: 'NWP Modeling',
          status: 'ACTIVE',
          category: { name: 'NWP' },
          competencies: [{ competency: { name: 'Numerical Modeling' } }],
        },
      ],
      enrollments: [
        {
          id: 'e-1',
          courseId: 'c-radar',
          userId: 'te-1',
          status: 'COMPLETED',
          completionPercentage: 100,
          enrolledAt: new Date('2026-12-05T10:00:00Z'),
          completedAt: new Date('2026-12-06T10:00:00Z'),
          user: { profile: { divisionId: 'div-delhi', division: { name: 'Delhi HQ' } } },
        },
        {
          id: 'e-2',
          courseId: 'c-nwp',
          userId: 'te-2',
          status: 'ENROLLED',
          completionPercentage: 40,
          enrolledAt: new Date('2026-10-05T10:00:00Z'),
          completedAt: null,
          user: { profile: { divisionId: 'div-pune', division: { name: 'Pune' } } },
        },
        {
          // DROPPED enrollment must be excluded
          id: 'e-dropped',
          courseId: 'c-nwp',
          userId: 'te-1',
          status: 'DROPPED',
          completionPercentage: 0,
          enrolledAt: new Date('2026-12-04T10:00:00Z'),
          completedAt: null,
          user: { profile: { divisionId: 'div-delhi', division: { name: 'Delhi HQ' } } },
        },
      ],
      attempts: [
        {
          id: 'a-1',
          assessmentId: 'ass-1',
          userId: 'te-1',
          percentage: 88,
          passed: true,
          gradingStatus: 'GRADED',
          submittedAt: new Date('2026-12-06T11:00:00Z'),
          assessment: { courseId: 'c-radar' },
          user: { profile: { divisionId: 'div-delhi' } },
        },
      ],
      feedbacks: [
        {
          id: 'f-1',
          courseId: 'c-radar',
          rating: 5,
          createdAt: new Date('2026-12-06T12:00:00Z'),
        },
      ],
      certificates: [
        {
          id: 'cert-1',
          userId: 'te-1',
          issueDate: '2026-12-06',
          createdAt: new Date('2026-12-06T12:00:00Z'),
          user: { profile: { divisionId: 'div-delhi', division: { name: 'Delhi HQ' } } },
        },
        {
          id: 'cert-2',
          userId: 'te-2',
          issueDate: '2026-10-10',
          createdAt: new Date('2026-10-10T12:00:00Z'),
          user: { profile: { divisionId: 'div-pune', division: { name: 'Pune' } } },
        },
      ],
      competenciesCount: 2,
      competencyScores: [{ score: 85, userId: 'te-1' }],
      lessonProgress: [
        {
          userId: 'te-1',
          updatedAt: new Date('2026-12-06T09:00:00Z'),
          completedAt: new Date('2026-12-06T09:00:00Z'),
          lesson: { module: { courseId: 'c-radar' } },
        },
      ],
      studyActivities: [
        { userId: 'te-1', hours: 2.5, createdAt: new Date('2026-12-07T09:00:00Z') },
      ],
      auditLogsCount: 12,
      approvedDigilockerUsersCount: 1,
    });

    it('filters enrollments, assessments, courses, and divisions dynamically without hardcoded numbers', () => {
      const snapshot = makeOrgSnapshot() as any;

      const all = buildAdminAnalysisAnalytics(snapshot, { timeframe: 'all' }, now);
      expect(all.kpis.totalEnrollments).toBe(2); // DROPPED excluded
      expect(all.kpis.completedEnrollments).toBe(1);
      expect(all.kpis.completionRate).toBe(50);
      expect(all.kpis.avgAssessmentScore).toBe(88);
      expect(all.kpis.certificatesIssued).toBe(2);
      expect(all.participationHeatmap.weeks).toHaveLength(22);
      expect(all.assessmentOutcomes.passedCount).toBe(1);
      expect(all.assessmentOutcomes.notAttemptedCount).toBe(1);

      const delhiOnly = buildAdminAnalysisAnalytics(
        snapshot,
        { timeframe: '30d', divisionId: 'div-delhi' },
        now,
      );
      expect(delhiOnly.kpis.totalEnrollments).toBe(1);
      expect(delhiOnly.kpis.completionRate).toBe(100);
      expect(delhiOnly.kpis.certificatesIssued).toBe(1);
      expect(delhiOnly.divisionAnalysis).toHaveLength(1);
      expect(delhiOnly.divisionAnalysis[0].name).toBe('Delhi HQ');

      // AdminDashboard and AdminAnalysis agree on filtered certificate counts
      const delhiDash = buildAdminDashboardAnalytics(
        snapshot,
        { timeframe: '30d', divisionId: 'div-delhi' },
        now,
      );
      expect(delhiDash.totals.certificatesIssued).toBe(1);

      const pune30d = buildAdminAnalysisAnalytics(
        snapshot,
        { timeframe: '30d', divisionId: 'div-pune' },
        now,
      );
      expect(pune30d.kpis.certificatesIssued).toBe(0);

      // Course with zero attempts returns null avgScore rather than fake 50/65/70
      const nwpCourse = buildAdminAnalysisAnalytics(
        snapshot,
        { timeframe: 'all', courseId: 'c-nwp' },
        now,
      );
      expect(nwpCourse.coursePerformance).toHaveLength(1);
      expect(nwpCourse.coursePerformance[0].avgScore).toBeNull();
      expect(nwpCourse.kpis.avgAssessmentScore).toBeNull();
    });

    it('counts each eligible trainee once in assessment outcomes and excludes IN_PROGRESS attempts', () => {
      const enrollments: any[] = [
        { id: 'eA', courseId: 'c1', userId: 'uA', status: 'ENROLLED', completionPercentage: 50, enrolledAt: now, completedAt: null, divisionId: null, divisionName: null },
        { id: 'eB', courseId: 'c1', userId: 'uB', status: 'ENROLLED', completionPercentage: 50, enrolledAt: now, completedAt: null, divisionId: null, divisionName: null },
        { id: 'eC', courseId: 'c1', userId: 'uC', status: 'ENROLLED', completionPercentage: 20, enrolledAt: now, completedAt: null, divisionId: null, divisionName: null },
        { id: 'eD', courseId: 'c1', userId: 'uD', status: 'ENROLLED', completionPercentage: 30, enrolledAt: now, completedAt: null, divisionId: null, divisionName: null },
      ];
      const attempts: any[] = [
        // Trainee A: failed then passed
        { id: 'a1', assessmentId: 'ass1', courseId: 'c1', userId: 'uA', percentage: 40, passed: false, gradingStatus: 'GRADED', submittedAt: new Date('2026-12-01T10:00:00Z'), divisionId: null },
        { id: 'a2', assessmentId: 'ass1', courseId: 'c1', userId: 'uA', percentage: 85, passed: true, gradingStatus: 'GRADED', submittedAt: new Date('2026-12-02T10:00:00Z'), divisionId: null },
        // Trainee B: failed once
        { id: 'b1', assessmentId: 'ass1', courseId: 'c1', userId: 'uB', percentage: 35, passed: false, gradingStatus: 'GRADED', submittedAt: new Date('2026-12-02T10:00:00Z'), divisionId: null },
        // Trainee D: in-progress only -> must count as Not attempted
        { id: 'd1', assessmentId: 'ass1', courseId: 'c1', userId: 'uD', percentage: 0, passed: false, gradingStatus: 'IN_PROGRESS', submittedAt: new Date('2026-12-03T10:00:00Z'), divisionId: null },
      ];

      const outcome = buildAssessmentOutcomeBreakdown(attempts, enrollments);
      expect(outcome.totalEligibleParticipants).toBe(4);
      expect(outcome.passedCount).toBe(1);
      expect(outcome.retakeNeededCount).toBe(1);
      expect(outcome.notAttemptedCount).toBe(2);
      expect(outcome.passedCount + outcome.retakeNeededCount + outcome.notAttemptedCount).toBe(4);
      expect(outcome.passedPercent).toBe(25);
      expect(outcome.retakeNeededPercent).toBe(25);
      expect(outcome.notAttemptedPercent).toBe(50);
    });

    it('returns null percentages cleanly when an organization has zero data', () => {
      const emptySnapshot: any = {
        divisions: [{ id: 'div-1', name: 'Empty Div', zone: 'North', color: '#1f5eff' }],
        users: [],
        courses: [{ id: 'c-1', code: 'C1', title: 'Empty Course', status: 'ACTIVE', category: { name: 'Radar' }, competencies: [] }],
        enrollments: [],
        attempts: [],
        feedbacks: [],
        certificates: [],
        competenciesCount: 0,
        competencyScores: [],
        lessonProgress: [],
        studyActivities: [],
        auditLogsCount: 0,
        approvedDigilockerUsersCount: 0,
      };
      const result = buildAdminAnalysisAnalytics(emptySnapshot, undefined, now);
      expect(result.kpis.completionRate).toBeNull();
      expect(result.kpis.avgAssessmentScore).toBeNull();
      expect(result.assessmentOutcomes.passedPercent).toBeNull();
      expect(result.coursePerformance[0].completionRate).toBeNull();
      expect(result.divisionAnalysis[0].completionRate).toBeNull();
    });
  });

  describe('Trainer & Trainee Dashboard Builders', () => {
    it('never fabricates synthetic trainer monthly trends or default ratings/scores', () => {
      const now = new Date('2026-12-08T12:00:00Z');
      const result = buildTrainerDashboardAnalytics(
        'tr-1',
        {
          ownedCourses: [{ id: 'c-1', code: 'C1', title: 'Course', status: 'ACTIVE', category: { name: 'Radar' } }],
          enrollments: [],
          assessments: [],
          attempts: [],
          feedbacks: [],
          maxActiveTrainees: 20,
          assignments: [],
          activities: [],
        },
        undefined,
        now,
      );

      expect(result.avgCompletion).toBeNull();
      expect(result.avgAssessmentScore).toBeNull();
      expect(result.avgCourseRating).toBeNull();
      expect(result.monthlyTrends.every((m) => m.enrolled === 0 && m.completed === 0)).toBe(true);
    });

    it('computes trainee streak, weekly study hours, and next deadline from persisted records', () => {
      const now = new Date('2026-12-08T12:00:00Z');
      const result = buildTraineeDashboardAnalytics(
        'te-1',
        {
          enrollments: [
            {
              id: 'e-1',
              courseId: 'c-1',
              status: 'ENROLLED',
              completionPercentage: 60,
              enrolledAt: new Date('2026-12-01T10:00:00Z'),
              completedAt: null,
            },
          ],
          attempts: [],
          allCourseAssessments: [
            { id: 'ass-1', deadline: new Date('2026-12-20T00:00:00Z'), title: 'Final Quiz' },
          ],
          certificatesCount: 0,
          competencyScores: [{ score: 75, targetScore: 85 }],
          lessonProgress: [],
          studyActivities: [
            { day: 'Tue', hours: 2.0, topic: 'Radar', createdAt: new Date('2026-12-08T09:00:00Z') },
            { day: 'Mon', hours: 1.5, topic: 'Radar', createdAt: new Date('2026-12-07T09:00:00Z') },
          ],
          assignedActivities: [{ id: 'act-1', status: 'PENDING', dueDate: null }],
        },
        undefined,
        now,
      );

      expect(result.studyStreakDays).toBe(2);
      expect(result.studyHoursThisWeek).toBe(3.5);
      expect(result.nextAssessmentDeadline).toBe('2026-12-20T00:00:00.000Z');
      expect(result.monthlyProgress.every((m) => m.scoreNum === null)).toBe(true);
    });
  });

  describe('AnalyticsEngineController RBAC & Cross-Role Scoping', () => {
    it('enforces strict role metadata on all analytics endpoints', () => {
      expect(Reflect.getMetadata(ROLES_KEY, AnalyticsEngineController.prototype.getAdminDashboard)).toEqual([Role.ADMIN]);
      expect(Reflect.getMetadata(ROLES_KEY, AnalyticsEngineController.prototype.getAdminAnalysis)).toEqual([Role.ADMIN]);
      expect(Reflect.getMetadata(ROLES_KEY, AnalyticsEngineController.prototype.getTrainerDashboard)).toEqual([Role.TRAINER, Role.ADMIN]);
      expect(Reflect.getMetadata(ROLES_KEY, AnalyticsEngineController.prototype.getTraineeDashboard)).toEqual([Role.TRAINEE, Role.ADMIN]);
    });

    it('blocks non-admin from requesting another user analytics scope', async () => {
      const controller = new AnalyticsEngineController({
        getTrainerDashboard: jest.fn(),
        getTraineeDashboard: jest.fn(),
      } as unknown as AnalyticsEngineService);

      await expect(
        controller.getTrainerDashboard('tr-1', Role.TRAINER, 'tr-2', {}),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        controller.getTraineeDashboard('te-1', Role.TRAINEE, 'te-2', {}),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
