import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class AnalyticsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getOrganizationSnapshot() {
    const [
      divisions,
      users,
      courses,
      enrollments,
      attempts,
      feedbacks,
      certificates,
      competenciesCount,
      competencyScores,
      lessonProgress,
      studyActivities,
      auditLogsCount,
      approvedDigilockerUsersCount,
    ] = await Promise.all([
      this.prisma.division.findMany({
        select: { id: true, name: true, zone: true, color: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.user.findMany({
        select: {
          id: true,
          role: true,
          accountStatus: true,
          profile: { select: { divisionId: true, division: { select: { name: true } } } },
        },
      }),
      this.prisma.course.findMany({
        include: {
          category: { select: { name: true } },
          competencies: { include: { competency: { select: { name: true } } } },
          trainers: { select: { userId: true } },
        },
        orderBy: { title: 'asc' },
      }),
      this.prisma.courseEnrollment.findMany({
        select: {
          id: true,
          courseId: true,
          userId: true,
          status: true,
          completionPercentage: true,
          enrolledAt: true,
          completedAt: true,
          user: {
            select: {
              profile: { select: { divisionId: true, division: { select: { name: true } } } },
            },
          },
        },
      }),
      this.prisma.assessmentAttempt.findMany({
        select: {
          id: true,
          assessmentId: true,
          userId: true,
          percentage: true,
          passed: true,
          gradingStatus: true,
          submittedAt: true,
          assessment: { select: { courseId: true } },
          user: {
            select: {
              profile: { select: { divisionId: true } },
            },
          },
        },
      }),
      this.prisma.courseFeedback.findMany({
        select: {
          id: true,
          courseId: true,
          rating: true,
          createdAt: true,
          user: { select: { profile: { select: { divisionId: true, division: { select: { name: true } } } } } },
        },
      }),
      this.prisma.certificate.findMany({
        select: {
          id: true,
          userId: true,
          issueDate: true,
          createdAt: true,
          user: {
            select: {
              profile: { select: { divisionId: true, division: { select: { name: true } } } },
            },
          },
        },
      }),
      this.prisma.competency.count(),
      this.prisma.userCompetencyScore.findMany({
        select: { score: true, userId: true },
      }),
      this.prisma.lessonProgress.findMany({
        where: { isCompleted: true },
        select: {
          userId: true,
          updatedAt: true,
          completedAt: true,
          lesson: {
            select: {
              module: { select: { courseId: true } },
            },
          },
        },
      }),
      this.prisma.studyActivity.findMany({
        select: { userId: true, hours: true, createdAt: true },
      }),
      this.prisma.auditLog.count(),
      this.prisma.certificateVerificationReport
        .findMany({
          where: {
            status: { in: ['VERIFIED_EXACT_MATCH', 'VERIFIED_FIELDS_MATCH_DIFFERENT_PDF'] },
          },
          distinct: ['userId'],
          select: { userId: true },
        })
        .then((rows) => rows.length),
    ]);

    return {
      divisions,
      users,
      courses,
      enrollments,
      attempts,
      feedbacks,
      certificates,
      competenciesCount,
      competencyScores,
      lessonProgress,
      studyActivities,
      auditLogsCount,
      approvedDigilockerUsersCount,
    };
  }

  async getTrainerSnapshot(trainerId: string) {
    const ownedCourses = await this.prisma.course.findMany({
      where: {
        OR: [{ authorId: trainerId }, { trainers: { some: { userId: trainerId } } }],
      },
      select: {
        id: true,
        code: true,
        title: true,
        status: true,
        category: { select: { name: true } },
      },
    });
    const courseIds = ownedCourses.map((c) => c.id);

    const [
      enrollments,
      assessments,
      attempts,
      feedbacks,
      trainerProfile,
      assignments,
      activities,
    ] = await Promise.all([
      courseIds.length > 0
        ? this.prisma.courseEnrollment.findMany({
            where: { courseId: { in: courseIds } },
            select: {
              id: true,
              courseId: true,
              userId: true,
              status: true,
              completionPercentage: true,
              enrolledAt: true,
              completedAt: true,
              user: { select: { profile: { select: { divisionId: true, division: { select: { name: true } } } } } },
            },
          })
        : Promise.resolve([]),
      courseIds.length > 0
        ? this.prisma.assessment.findMany({
            where: { courseId: { in: courseIds } },
            select: { id: true, courseId: true },
          })
        : Promise.resolve([]),
      courseIds.length > 0
        ? this.prisma.assessmentAttempt.findMany({
            where: { assessment: { courseId: { in: courseIds } } },
            select: {
              id: true,
              assessmentId: true,
              userId: true,
              percentage: true,
              passed: true,
              gradingStatus: true,
              submittedAt: true,
              assessment: { select: { courseId: true } },
            },
          })
        : Promise.resolve([]),
      this.prisma.courseFeedback.findMany({
        where: courseIds.length > 0
          ? { OR: [{ trainerId }, { courseId: { in: courseIds } }] }
          : { trainerId },
        select: { id: true, courseId: true, rating: true, createdAt: true },
      }),
      this.prisma.trainerProfile.findUnique({
        where: { userId: trainerId },
        select: { maxActiveTrainees: true },
      }),
      this.prisma.trainerTraineeAssignment.findMany({
        where: { trainerId, status: 'ACTIVE' },
        select: { traineeId: true },
      }),
      this.prisma.learningActivityAssignment.findMany({
        where: { trainerId },
        select: { id: true, traineeId: true, status: true },
      }),
    ]);

    return {
      ownedCourses,
      enrollments,
      assessments,
      attempts,
      feedbacks,
      maxActiveTrainees: trainerProfile?.maxActiveTrainees ?? 20,
      assignments,
      activities,
    };
  }

  async getTraineeSnapshot(traineeId: string) {
    const [
      enrollments,
      attempts,
      allCourseAssessments,
      certificatesCount,
      competencyScores,
      lessonProgress,
      studyActivities,
      assignedActivities,
    ] = await Promise.all([
      this.prisma.courseEnrollment.findMany({
        where: { userId: traineeId },
        select: {
          id: true,
          courseId: true,
          status: true,
          completionPercentage: true,
          enrolledAt: true,
          completedAt: true,
        },
      }),
      this.prisma.assessmentAttempt.findMany({
        where: { userId: traineeId },
        select: {
          id: true,
          assessmentId: true,
          percentage: true,
          passed: true,
          gradingStatus: true,
          submittedAt: true,
        },
        orderBy: { submittedAt: 'asc' },
      }),
      this.prisma.assessment.findMany({
        where: {
          status: { in: ['LIVE', 'SCHEDULED'] },
          OR: [
            { courseId: null },
            { course: { enrollments: { some: { userId: traineeId, status: { not: 'DROPPED' } } } } },
          ],
        },
        select: { id: true, deadline: true, title: true },
      }),
      this.prisma.certificate.count({ where: { userId: traineeId } }),
      this.prisma.userCompetencyScore.findMany({
        where: { userId: traineeId },
        select: { score: true, targetScore: true },
      }),
      this.prisma.lessonProgress.findMany({
        where: { userId: traineeId, isCompleted: true },
        select: { updatedAt: true, completedAt: true },
      }),
      this.prisma.studyActivity.findMany({
        where: { userId: traineeId },
        select: { day: true, hours: true, topic: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.learningActivityAssignment.findMany({
        where: { traineeId },
        select: { id: true, status: true, dueDate: true },
      }),
    ]);

    return {
      enrollments,
      attempts,
      allCourseAssessments,
      certificatesCount,
      competencyScores,
      lessonProgress,
      studyActivities,
      assignedActivities,
    };
  }
}
