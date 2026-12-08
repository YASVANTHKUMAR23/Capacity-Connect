import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { EventsService } from '../events/events.service';
import { CompetencyPythonBridge } from './competency-python.bridge';

const LEGACY_DEFAULT_ROLE_TITLES = new Set([
  'Senior Scientist / Lead Trainer',
  'Lead Cyclonic & Satellite Meteorologist',
]);
const LEGACY_DEFAULT_SPECIALIZATIONS = new Set([
  'Tropical Cyclones & Satellite Meteorology',
  'Tropical Cyclones, Radar & Satellite Meteorology',
]);
const LEGACY_DEFAULT_ORGS = new Set(['India Meteorological Department']);

@Injectable()
export class TrainerCompetencyService {
  private readonly logger = new Logger(TrainerCompetencyService.name);
  private readonly inFlightRecalc = new Map<string, Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly pythonBridge: CompetencyPythonBridge,
    @Optional() private readonly events?: EventsService,
  ) {}

  async recalculateForTrainer(trainerId: string) {
    const [trainer, competencies, categories] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: trainerId },
        include: {
          trainerProfile: true,
          qualifications: true,
          skills: true,
          authoredCourses: {
            include: { category: true, competencies: { include: { competency: true } } },
          },
          assignedCourses: {
            include: {
              course: {
                include: { category: true, competencies: { include: { competency: true } } },
              },
            },
          },
        },
      }),
      this.prisma.competency.findMany({ select: { name: true, category: true } }),
      this.prisma.courseCategory.findMany({ select: { id: true, name: true } }),
    ]);

    if (!trainer || trainer.role !== 'TRAINER') return null;

    const tp = trainer.trainerProfile;
    const isOnboardingCompleted = Boolean(tp?.onboardingCompleted);

    const sanitizeLegacy = (
      val: string | null | undefined,
      legacyDefaults: Set<string>,
    ): string => {
      const clean = (val || '').trim();
      if (!clean) return '';
      if (!isOnboardingCompleted && legacyDefaults.has(clean)) return '';
      return clean;
    };

    const primaryCat = tp?.primaryCourseCategoryId
      ? categories.find((c) => c.id === tp.primaryCourseCategoryId)?.name
      : undefined;

    const courses = [
      ...trainer.authoredCourses,
      ...trainer.assignedCourses.map((ac) => ac.course),
    ];
    const courseNames = Array.from(
      new Set(
        [
          tp?.primaryCourseName,
          ...courses.map((c) => c.title),
        ].filter((v): v is string => Boolean(v && v.trim())),
      ),
    );
    const courseCategories = Array.from(
      new Set(
        [
          primaryCat,
          ...courses.map((c) => c.category?.name),
        ].filter((v): v is string => Boolean(v && v.trim())),
      ),
    );

    const cleanSpecialization = sanitizeLegacy(
      tp?.specialization,
      LEGACY_DEFAULT_SPECIALIZATIONS,
    );
    const cleanDegreeSpec = sanitizeLegacy(
      tp?.degreeSpecialization,
      LEGACY_DEFAULT_SPECIALIZATIONS,
    );
    const cleanDesignation = sanitizeLegacy(
      tp?.roleTitle,
      LEGACY_DEFAULT_ROLE_TITLES,
    );
    const cleanOrganization =
      sanitizeLegacy(tp?.organization, LEGACY_DEFAULT_ORGS) ||
      (isOnboardingCompleted ? (trainer.organization || '').trim() : '');

    // Treat legacy default yearsExperience=12 as unprovided when onboarding has not been completed
    const rawYears = tp?.yearsExperience;
    const yearsExperience =
      rawYears == null || (!isOnboardingCompleted && rawYears === 12) || rawYears <= 0
        ? null
        : rawYears;

    const subjectExpertise = Array.from(
      new Set(
        [
          ...(tp?.subjectExpertise || []),
          ...(cleanSpecialization ? [cleanSpecialization] : []),
          ...trainer.skills.filter((s) => s.isSpecial).map((s) => s.name),
        ].filter((v): v is string => Boolean(v && v.trim())),
      ),
    );

    const payload = {
      trainerId: trainer.id,
      qualifications: trainer.qualifications.map((q) =>
        [q.degree, q.institution].filter(Boolean).join(' - '),
      ),
      degreeSpecialization: cleanDegreeSpec || cleanSpecialization,
      yearsExperience,
      organization: cleanOrganization,
      designation: cleanDesignation,
      subjectExpertise,
      technicalSkills: trainer.skills.map((s) => s.name),
      courseNames,
      courseCategories,
      targetSubjects: competencies.map((c) => ({ subject: c.name, category: c.category })),
    };

    const result = await this.pythonBridge.runTask<{
      trainerId: string;
      subjects: Array<{
        subject: string;
        category: string;
        informationScore: number;
        suitableToTeach: boolean;
        supportingEvidence: any;
        missingInformation: string[];
        calculatedAt: string;
      }>;
    }>('trainer_information', payload);

    const saved = [];
    for (const item of result.subjects || []) {
      const row = await this.prisma.trainerCompetencyAnalysis.upsert({
        where: { trainerId_subject: { trainerId, subject: item.subject } },
        create: {
          trainerId,
          subject: item.subject,
          category: item.category || 'Core Meteorology',
          informationScore: item.informationScore,
          suitableToTeach: item.suitableToTeach,
          supportingEvidence: item.supportingEvidence ?? undefined,
          missingInformation: item.missingInformation || [],
          calculatedAt: new Date(item.calculatedAt || Date.now()),
        },
        update: {
          category: item.category || 'Core Meteorology',
          informationScore: item.informationScore,
          suitableToTeach: item.suitableToTeach,
          supportingEvidence: item.supportingEvidence ?? undefined,
          missingInformation: item.missingInformation || [],
          calculatedAt: new Date(item.calculatedAt || Date.now()),
        },
      });
      saved.push(row);
    }

    this.events?.emit({
      type: 'competency.updated',
      entityId: trainerId,
      targetUserIds: [trainerId],
      targetRoles: ['ADMIN', 'TRAINER', 'TRAINEE'],
    });

    return saved;
  }

  async recalculateFeedbackForTrainer(trainerId: string) {
    const feedbacks = await this.prisma.courseFeedback.findMany({
      where: {
        OR: [
          { trainerId },
          { course: { authorId: trainerId } },
          { course: { trainers: { some: { userId: trainerId } } } },
        ],
      },
      include: {
        course: {
          include: {
            category: true,
            competencies: { include: { competency: true } },
          },
        },
      },
    });

    const feedbackItems = feedbacks.map((fb) => {
      const courseSubjects = Array.from(
        new Set(
          (fb.course?.competencies || [])
            .map((cc) => cc.competency?.name?.trim())
            .filter((name): name is string => Boolean(name)),
        ),
      );
      return {
        id: fb.id,
        rating: fb.rating,
        metrics: fb.metrics || {},
        comment: fb.comment || '',
        subjects: courseSubjects,
        category: fb.course?.category?.name?.trim() || '',
        source: fb.feedbackSource,
      };
    });

    const analysis = await this.pythonBridge.runTask<{
      trainerId: string;
      overall: any;
      bySubject: any[];
    }>('trainer_feedback', {
      trainerId,
      feedbackItems,
    });

    const buckets = [analysis.overall, ...(analysis.bySubject || [])].filter(Boolean);
    const activeSubjectKeys = buckets.map((b) => String(b.subject));
    await this.prisma.trainerFeedbackAnalysis.deleteMany({
      where: {
        trainerId,
        subject: { notIn: activeSubjectKeys },
      },
    });

    const saved = [];
    for (const bucket of buckets) {
      const row = await this.prisma.trainerFeedbackAnalysis.upsert({
        where: { trainerId_subject: { trainerId, subject: bucket.subject } },
        create: {
          trainerId,
          subject: bucket.subject,
          feedbackScore: bucket.feedbackScore ?? null,
          feedbackCount: bucket.feedbackCount || 0,
          dataSufficiency: bucket.dataSufficiency || 'INSUFFICIENT_DATA',
          sentimentBreakdown: bucket.sentimentBreakdown ?? undefined,
          aspectScores: bucket.aspectScores ?? undefined,
          teachingClarityLevel: bucket.teachingClarityLevel || null,
          subjectExplanationLevel: bucket.subjectExplanationLevel || null,
          practicalExplanationLevel: bucket.practicalExplanationLevel || null,
          doubtClarificationLevel: bucket.doubtClarificationLevel || null,
          calculatedAt: new Date(bucket.calculatedAt || Date.now()),
        },
        update: {
          feedbackScore: bucket.feedbackScore ?? null,
          feedbackCount: bucket.feedbackCount || 0,
          dataSufficiency: bucket.dataSufficiency || 'INSUFFICIENT_DATA',
          sentimentBreakdown: bucket.sentimentBreakdown ?? undefined,
          aspectScores: bucket.aspectScores ?? undefined,
          teachingClarityLevel: bucket.teachingClarityLevel || null,
          subjectExplanationLevel: bucket.subjectExplanationLevel || null,
          practicalExplanationLevel: bucket.practicalExplanationLevel || null,
          doubtClarificationLevel: bucket.doubtClarificationLevel || null,
          calculatedAt: new Date(bucket.calculatedAt || Date.now()),
        },
      });
      saved.push(row);
    }

    this.events?.emit({
      type: 'competency.updated',
      entityId: trainerId,
      targetUserIds: [trainerId],
      targetRoles: ['ADMIN', 'TRAINER', 'TRAINEE'],
    });

    return saved;
  }

  async ensureFreshForTrainer(trainerId: string): Promise<void> {
    const [latestInfo, latestFeedbackAnalysis, user, profile, latestCourse, latestFeedback] =
      await Promise.all([
        this.prisma.trainerCompetencyAnalysis.findFirst({
          where: { trainerId },
          orderBy: { calculatedAt: 'desc' },
          select: { calculatedAt: true },
        }),
        this.prisma.trainerFeedbackAnalysis.findFirst({
          where: { trainerId },
          orderBy: { calculatedAt: 'desc' },
          select: { calculatedAt: true },
        }),
        this.prisma.user.findUnique({
          where: { id: trainerId },
          select: { updatedAt: true },
        }),
        this.prisma.trainerProfile.findUnique({
          where: { userId: trainerId },
          select: { updatedAt: true },
        }),
        this.prisma.course.findFirst({
          where: {
            OR: [{ authorId: trainerId }, { trainers: { some: { userId: trainerId } } }],
          },
          orderBy: { updatedAt: 'desc' },
          select: { updatedAt: true },
        }),
        this.prisma.courseFeedback.findFirst({
          where: {
            OR: [
              { trainerId },
              { course: { authorId: trainerId } },
              { course: { trainers: { some: { userId: trainerId } } } },
            ],
          },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        }),
      ]);

    const infoSourceDates: Date[] = [
      user?.updatedAt,
      profile?.updatedAt,
      latestCourse?.updatedAt,
    ].filter((d): d is Date => d instanceof Date && !Number.isNaN(d.getTime()));

    const latestInfoSourceAt =
      infoSourceDates.length > 0
        ? new Date(Math.max(...infoSourceDates.map((d) => d.getTime())))
        : null;

    const infoStale =
      !latestInfo?.calculatedAt ||
      (latestInfoSourceAt !== null && latestInfo.calculatedAt.getTime() < latestInfoSourceAt.getTime());

    const feedbackStale =
      !latestFeedbackAnalysis?.calculatedAt ||
      (latestFeedback?.createdAt != null &&
        latestFeedbackAnalysis.calculatedAt.getTime() < latestFeedback.createdAt.getTime());

    if (!infoStale && !feedbackStale) {
      return;
    }

    const existing = this.inFlightRecalc.get(trainerId);
    if (existing) {
      return existing;
    }

    const task = (async () => {
      try {
        if (infoStale) {
          await this.recalculateForTrainer(trainerId);
        }
        if (feedbackStale) {
          await this.recalculateFeedbackForTrainer(trainerId);
        }
      } catch (err: any) {
        this.logger.warn(`Failed incremental refresh for trainer ${trainerId}: ${err?.message}`);
      } finally {
        this.inFlightRecalc.delete(trainerId);
      }
    })();

    this.inFlightRecalc.set(trainerId, task);
    return task;
  }

  async safeRecalculateAllForTrainer(trainerId: string) {
    const existing = this.inFlightRecalc.get(trainerId);
    if (existing) {
      return existing;
    }
    const task = (async () => {
      try {
        await this.recalculateForTrainer(trainerId);
        await this.recalculateFeedbackForTrainer(trainerId);
      } catch (err: any) {
        this.logger.warn(`Failed to recalculate trainer competency for ${trainerId}: ${err?.message}`);
      } finally {
        this.inFlightRecalc.delete(trainerId);
      }
    })();
    this.inFlightRecalc.set(trainerId, task);
    return task;
  }
}
