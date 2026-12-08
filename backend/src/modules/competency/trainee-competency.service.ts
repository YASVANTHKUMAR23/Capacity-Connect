import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { EventsService } from '../events/events.service';
import { CompetencyPythonBridge } from './competency-python.bridge';

const ONBOARDING_ASSESSMENT_CODE = 'IMD_TRAINEE_ONBOARDING_DIAGNOSTIC_V1';

@Injectable()
export class TraineeCompetencyService {
  private readonly logger = new Logger(TraineeCompetencyService.name);
  private readonly inFlightRecalc = new Map<string, Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly pythonBridge: CompetencyPythonBridge,
    @Optional() private readonly events?: EventsService,
  ) {}

  async recalculateForTrainee(traineeId: string) {
    const [trainee, competencies, entranceAttempt, enrollments, attempts, studyActivities] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: traineeId },
          include: {
            traineeProfile: true,
            qualifications: true,
            workExperiences: true,
            skills: true,
          },
        }),
        this.prisma.competency.findMany({ select: { id: true, name: true, category: true } }),
        this.prisma.assessmentAttempt.findFirst({
          where: {
            userId: traineeId,
            assessment: { code: ONBOARDING_ASSESSMENT_CODE },
            gradingStatus: 'GRADED',
          },
          orderBy: { submittedAt: 'desc' },
          include: {
            answers: {
              include: {
                question: { select: { topic: true, points: true } },
              },
            },
          },
        }),
        this.prisma.courseEnrollment.findMany({
          where: { userId: traineeId, status: { not: 'DROPPED' } },
          include: {
            course: {
              include: {
                category: true,
                competencies: { include: { competency: true } },
              },
            },
          },
        }),
        this.prisma.assessmentAttempt.findMany({
          where: {
            userId: traineeId,
            gradingStatus: 'GRADED',
            assessment: { code: { not: ONBOARDING_ASSESSMENT_CODE } },
          },
          include: {
            assessment: {
              include: {
                course: {
                  include: {
                    category: true,
                    competencies: { include: { competency: true } },
                  },
                },
              },
            },
            answers: {
              include: { question: { select: { topic: true, points: true } } },
            },
          },
        }),
        this.prisma.studyActivity.findMany({
          where: { userId: traineeId },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
      ]);

    if (!trainee || trainee.role !== 'TRAINEE') return null;

    const tp = trainee.traineeProfile;
    const payload = {
      traineeId: trainee.id,
      onboarding: {
        qualifications: trainee.qualifications.map((q) =>
          [q.degree, q.institution].filter(Boolean).join(' - '),
        ),
        degreeSpecialization: tp?.degreeSpecialization || '',
        academicBackground: tp?.academicBackground || '',
        technicalSkills: trainee.skills.map((s) => s.name),
        interests: tp?.interests || [],
        preferredSubjects: tp?.preferredSubjects || [],
        learningGoals: tp?.learningGoals || '',
        previousLearningExp:
          tp?.previousLearningExp ||
          trainee.workExperiences.map((w) => [w.role, w.organization, w.duration].filter(Boolean).join(' ')).join('; '),
      },
      entranceAssessment: entranceAttempt
        ? {
            submitted: true,
            overallPercentage: entranceAttempt.percentage ?? 0,
            answers: entranceAttempt.answers.map((ans) => ({
              topic: ans.question?.topic || '',
              isCorrect: ans.isCorrect,
              pointsEarned: ans.marksAwarded,
              pointsPossible: ans.question?.points || 10,
            })),
          }
        : { submitted: false, answers: [] },
      enrollments: enrollments.map((e) => ({
        courseId: e.courseId,
        courseTitle: e.course.title,
        category: e.course.category?.name || '',
        completionPercentage: e.completionPercentage,
        competencies: e.course.competencies.map((cc) => cc.competency.name),
      })),
      courseAssessments: attempts.map((att) => ({
        assessmentId: att.assessmentId,
        assessmentTitle: att.assessment.title,
        courseTitle: att.assessment.course?.title || '',
        category: att.assessment.course?.category?.name || '',
        percentage: att.percentage ?? 0,
        competencies: att.assessment.course?.competencies.map((cc) => cc.competency.name) || [],
        topic: att.answers.map((a) => a.question?.topic).filter(Boolean).join(', '),
      })),
      studyActivities: studyActivities.map((sa) => ({
        topic: sa.topic,
        hours: sa.hours,
      })),
      subjects: competencies.map((c) => ({
        id: c.id,
        subject: c.name,
        category: c.category,
        targetScore: 80,
      })),
    };

    const result = await this.pythonBridge.runTask<{
      traineeId: string;
      subjects: Array<{
        subject: string;
        category: string;
        competencyScore: number | null;
        targetScore: number;
        proficiencyStatus: string;
        knowledgeLevel: string;
        strengths: string[];
        competencyGaps: string[];
        learningProgress: number;
        evidenceUsed: any;
        dataSufficiency: string;
        calculatedAt: string;
      }>;
    }>('trainee_competency', payload);

    const compByName = new Map(competencies.map((c) => [c.name.toLowerCase(), c]));
    const saved = [];

    for (const item of result.subjects || []) {
      const row = await this.prisma.traineeCompetencyAnalysis.upsert({
        where: { traineeId_subject: { traineeId, subject: item.subject } },
        create: {
          traineeId,
          subject: item.subject,
          category: item.category || 'Core Meteorology',
          competencyScore: item.competencyScore ?? null,
          targetScore: item.targetScore || 80,
          proficiencyStatus: item.proficiencyStatus || 'INSUFFICIENT_DATA',
          knowledgeLevel: item.knowledgeLevel || 'Unassessed',
          strengths: item.strengths || [],
          competencyGaps: item.competencyGaps || [],
          learningProgress: item.learningProgress || 0,
          evidenceUsed: item.evidenceUsed ?? undefined,
          dataSufficiency: item.dataSufficiency || 'INSUFFICIENT_DATA',
          calculatedAt: new Date(item.calculatedAt || Date.now()),
        },
        update: {
          category: item.category || 'Core Meteorology',
          competencyScore: item.competencyScore ?? null,
          targetScore: item.targetScore || 80,
          proficiencyStatus: item.proficiencyStatus || 'INSUFFICIENT_DATA',
          knowledgeLevel: item.knowledgeLevel || 'Unassessed',
          strengths: item.strengths || [],
          competencyGaps: item.competencyGaps || [],
          learningProgress: item.learningProgress || 0,
          evidenceUsed: item.evidenceUsed ?? undefined,
          dataSufficiency: item.dataSufficiency || 'INSUFFICIENT_DATA',
          calculatedAt: new Date(item.calculatedAt || Date.now()),
        },
      });
      saved.push(row);

      // Sync measured scores into UserCompetencyScore for backward compatibility with existing views
      const matchedComp = compByName.get(item.subject.toLowerCase());
      if (matchedComp && item.competencyScore !== null) {
        await this.prisma.userCompetencyScore.upsert({
          where: { userId_competencyId: { userId: traineeId, competencyId: matchedComp.id } },
          create: {
            userId: traineeId,
            competencyId: matchedComp.id,
            score: item.competencyScore,
            targetScore: item.targetScore || 80,
          },
          update: {
            score: item.competencyScore,
            targetScore: item.targetScore || 80,
          },
        });
      }
    }

    this.events?.emit({
      type: 'competency.updated',
      entityId: traineeId,
      targetUserIds: [traineeId],
      targetRoles: ['ADMIN', 'TRAINER', 'TRAINEE'],
    });

    return saved;
  }

  async ensureFreshForTrainee(traineeId: string): Promise<void> {
    const [latestAnalysis, user, profile, latestAttempt, latestEnrollment, latestLesson, latestStudy, latestActivity] =
      await Promise.all([
        this.prisma.traineeCompetencyAnalysis.findFirst({
          where: { traineeId },
          orderBy: { calculatedAt: 'desc' },
          select: { calculatedAt: true },
        }),
        this.prisma.user.findUnique({
          where: { id: traineeId },
          select: { updatedAt: true },
        }),
        this.prisma.traineeProfile.findUnique({
          where: { userId: traineeId },
          select: { updatedAt: true },
        }),
        this.prisma.assessmentAttempt.findFirst({
          where: { userId: traineeId, gradingStatus: 'GRADED' },
          orderBy: { submittedAt: 'desc' },
          select: { submittedAt: true },
        }),
        this.prisma.courseEnrollment.findFirst({
          where: { userId: traineeId },
          orderBy: { enrolledAt: 'desc' },
          select: { enrolledAt: true, completedAt: true },
        }),
        this.prisma.lessonProgress.findFirst({
          where: { userId: traineeId },
          orderBy: { updatedAt: 'desc' },
          select: { updatedAt: true },
        }),
        this.prisma.studyActivity.findFirst({
          where: { userId: traineeId },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        }),
        this.prisma.learningActivityAssignment.findFirst({
          where: { traineeId },
          orderBy: { updatedAt: 'desc' },
          select: { updatedAt: true },
        }),
      ]);

    const sourceTimestamps: Date[] = [
      user?.updatedAt,
      profile?.updatedAt,
      latestAttempt?.submittedAt,
      latestEnrollment?.enrolledAt,
      latestEnrollment?.completedAt ?? undefined,
      latestLesson?.updatedAt,
      latestStudy?.createdAt,
      latestActivity?.updatedAt,
    ].filter((d): d is Date => d instanceof Date && !Number.isNaN(d.getTime()));

    const latestSourceAt =
      sourceTimestamps.length > 0
        ? new Date(Math.max(...sourceTimestamps.map((d) => d.getTime())))
        : null;

    const isStale =
      !latestAnalysis?.calculatedAt ||
      (latestSourceAt !== null && latestAnalysis.calculatedAt.getTime() < latestSourceAt.getTime());

    if (isStale) {
      await this.safeRecalculateForTrainee(traineeId);
    }
  }

  async safeRecalculateForTrainee(traineeId: string) {
    const existing = this.inFlightRecalc.get(traineeId);
    if (existing) {
      return existing;
    }
    const task = (async () => {
      try {
        await this.recalculateForTrainee(traineeId);
      } catch (err: any) {
        this.logger.warn(`Failed to recalculate trainee competency for ${traineeId}: ${err?.message}`);
      } finally {
        this.inFlightRecalc.delete(traineeId);
      }
    })();
    this.inFlightRecalc.set(traineeId, task);
    return task;
  }
}
