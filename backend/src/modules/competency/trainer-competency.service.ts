import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CompetencyPythonBridge } from './competency-python.bridge';

@Injectable()
export class TrainerCompetencyService {
  private readonly logger = new Logger(TrainerCompetencyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pythonBridge: CompetencyPythonBridge,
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

    const subjectExpertise = Array.from(
      new Set(
        [
          ...(tp?.subjectExpertise || []),
          ...(tp?.specialization ? [tp.specialization] : []),
          ...trainer.skills.filter((s) => s.isSpecial).map((s) => s.name),
        ].filter((v): v is string => Boolean(v && v.trim())),
      ),
    );

    const payload = {
      trainerId: trainer.id,
      qualifications: trainer.qualifications.map((q) =>
        [q.degree, q.institution].filter(Boolean).join(' - '),
      ),
      degreeSpecialization: tp?.degreeSpecialization || tp?.specialization || '',
      yearsExperience: tp?.yearsExperience ?? 0,
      organization: tp?.organization || trainer.organization || '',
      designation: tp?.roleTitle || '',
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

    const feedbackItems = feedbacks.map((fb) => ({
      id: fb.id,
      rating: fb.rating,
      metrics: fb.metrics || {},
      comment: fb.comment || '',
      subject:
        fb.course?.competencies?.[0]?.competency?.name ||
        fb.course?.category?.name ||
        fb.course?.title ||
        'General',
      category: fb.course?.category?.name || 'General',
      source: fb.feedbackSource,
    }));

    const analysis = await this.pythonBridge.runTask<{
      trainerId: string;
      overall: any;
      bySubject: any[];
    }>('trainer_feedback', {
      trainerId,
      feedbackItems,
    });

    const buckets = [analysis.overall, ...(analysis.bySubject || [])].filter(Boolean);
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

    return saved;
  }

  async safeRecalculateAllForTrainer(trainerId: string) {
    try {
      await this.recalculateForTrainer(trainerId);
      await this.recalculateFeedbackForTrainer(trainerId);
    } catch (err: any) {
      this.logger.warn(`Failed to recalculate trainer competency for ${trainerId}: ${err?.message}`);
    }
  }
}
