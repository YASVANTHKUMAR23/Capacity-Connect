import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { AssignmentStatus, LearningActivityStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { EventsService } from '../events/events.service';
import { CompetencyPythonBridge } from './competency-python.bridge';
import { TrainerCompetencyService } from './trainer-competency.service';
import { TraineeCompetencyService } from './trainee-competency.service';

const MAX_ACTIVE_TRAINEES = 20;

@Injectable()
export class MatchingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pythonBridge: CompetencyPythonBridge,
    private readonly trainerCompetency: TrainerCompetencyService,
    private readonly traineeCompetency: TraineeCompetencyService,
    @Optional() private readonly events?: EventsService,
  ) {}

  private async resolveCanonicalPairScore(params: {
    subject: string;
    category: string;
    subjectExpertise: string[];
    trainerInfo: any;
    trainerFeedback: any;
    traineeComp: any;
    activeTraineeCount: number;
    operationalTarget?: number | null;
    alreadyAssignedTrainee: boolean;
    overrideReason?: string;
    isReassignment?: boolean;
  }) {
    const infoScore = params.trainerInfo?.informationScore ?? null;
    const fbScore =
      params.trainerFeedback && params.trainerFeedback.dataSufficiency === 'SUFFICIENT'
        ? params.trainerFeedback.feedbackScore
        : null;
    const traineeScore = params.traineeComp?.competencyScore ?? null;

    const scored = await this.pythonBridge.runTask<{
      eligible: boolean;
      trainerInformationScore: number | null;
      trainerFeedbackScore: number | null;
      trainerSuitabilityScore: number | null;
      traineeCompetencyScore: number | null;
      compatibilityScore: number | null;
      matchingExplanation: string;
    }>('score_compatibility', {
      subject: params.subject,
      category: params.category,
      subjectExpertise:
        params.subjectExpertise.length > 0
          ? params.subjectExpertise
          : params.trainerInfo?.suitableToTeach
            ? [params.subject]
            : [],
      trainerInformationScore: infoScore,
      trainerFeedbackScore: fbScore,
      activeTraineeCount: params.activeTraineeCount,
      operationalTarget: params.operationalTarget ?? null,
      alreadyAssignedTrainee: params.alreadyAssignedTrainee,
      overrideReason: params.overrideReason || '',
      isReassignment: Boolean(params.isReassignment),
      traineeCompetency: {
        competencyScore: traineeScore,
        proficiencyStatus: params.traineeComp?.proficiencyStatus || 'INSUFFICIENT_DATA',
      },
    });

    const rawCompat = scored?.compatibilityScore ?? null;
    if (
      rawCompat !== null &&
      (typeof rawCompat !== 'number' || !Number.isFinite(rawCompat) || rawCompat < 0 || rawCompat > 100)
    ) {
      throw new BadRequestException(`Invalid compatibility score returned: ${rawCompat}`);
    }
    const compatibilityScore =
      rawCompat !== null ? Math.round(rawCompat * 100) / 100 : null;

    return {
      infoScore: scored?.trainerInformationScore ?? infoScore,
      fbScore: scored?.trainerFeedbackScore ?? fbScore,
      suitabilityScore: scored?.trainerSuitabilityScore ?? null,
      traineeScore: scored?.traineeCompetencyScore ?? traineeScore,
      compatibilityScore,
      explanation: scored?.matchingExplanation || `Allocated for ${params.subject}.`,
    };
  }

  async recalculateAll() {
    const [trainers, trainees] = await Promise.all([
      this.prisma.user.findMany({
        where: { role: 'TRAINER', accountStatus: 'ACTIVE' },
        select: { id: true },
      }),
      this.prisma.user.findMany({
        where: { role: 'TRAINEE', accountStatus: 'ACTIVE' },
        select: { id: true },
      }),
    ]);

    for (const tr of trainers) {
      await this.trainerCompetency.safeRecalculateAllForTrainer(tr.id);
    }
    for (const te of trainees) {
      await this.traineeCompetency.safeRecalculateForTrainee(te.id);
    }

    this.events?.emit({
      type: 'competency.updated',
      entityId: 'recalculate-all',
      targetRoles: ['ADMIN', 'TRAINER', 'TRAINEE'],
      meta: {
        trainersEvaluated: trainers.length,
        traineesEvaluated: trainees.length,
      },
    });

    return {
      trainersEvaluated: trainers.length,
      traineesEvaluated: trainees.length,
    };
  }

  async getRecommendationsForTrainee(traineeId: string) {
    if (typeof this.traineeCompetency?.ensureFreshForTrainee === 'function') {
      await this.traineeCompetency.ensureFreshForTrainee(traineeId);
    }
    let traineeAnalyses = await this.prisma.traineeCompetencyAnalysis.findMany({
      where: { traineeId },
    });
    if (traineeAnalyses.length === 0) {
      await this.traineeCompetency.safeRecalculateForTrainee(traineeId);
      traineeAnalyses = await this.prisma.traineeCompetencyAnalysis.findMany({
        where: { traineeId },
      });
    }

    const trainers = await this.prisma.user.findMany({
      where: { role: 'TRAINER', accountStatus: 'ACTIVE' },
      include: {
        trainerProfile: true,
        trainerCompetencyAnalyses: true,
        trainerFeedbackAnalyses: true,
        skills: true,
      },
    });

    // Ensure trainer analyses are fresh & populated for active trainers (deduplicated per trainer)
    if (typeof this.trainerCompetency?.ensureFreshForTrainer === 'function') {
      await Promise.all(trainers.map((tr) => this.trainerCompetency.ensureFreshForTrainer(tr.id)));
    } else {
      for (const tr of trainers) {
        if (tr.trainerCompetencyAnalyses.length === 0) {
          await this.trainerCompetency.safeRecalculateAllForTrainer(tr.id);
        }
      }
    }

    const refreshedTrainers = await this.prisma.user.findMany({
      where: { role: 'TRAINER', accountStatus: 'ACTIVE' },
      include: {
        trainerProfile: true,
        trainerCompetencyAnalyses: true,
        trainerFeedbackAnalyses: true,
        skills: true,
      },
    });

    const activeAssignments = await this.prisma.trainerTraineeAssignment.findMany({
      where: { status: AssignmentStatus.ACTIVE },
      select: { trainerId: true, traineeId: true, subject: true },
    });

    const activeByTrainer = new Map<string, Set<string>>();
    for (const a of activeAssignments) {
      if (!a.trainerId) continue;
      if (!activeByTrainer.has(a.trainerId)) activeByTrainer.set(a.trainerId, new Set());
      activeByTrainer.get(a.trainerId)!.add(a.traineeId);
    }

    const traineeExisting = await this.prisma.trainerTraineeAssignment.findMany({
      where: { traineeId, status: { in: [AssignmentStatus.ACTIVE, AssignmentStatus.AWAITING_ALLOCATION] } },
      include: {
        trainer: {
          select: {
            id: true,
            fullName: true,
            trainerProfile: { select: { roleTitle: true, organization: true, division: true, specialization: true } },
          },
        },
      },
    });

    const matchInput = {
      traineeId,
      traineeCompetencies: traineeAnalyses.map((tc) => ({
        subject: tc.subject,
        category: tc.category,
        competencyScore: tc.competencyScore,
        proficiencyStatus: tc.proficiencyStatus,
      })),
      trainers: refreshedTrainers.map((tr) => {
        const tp = tr.trainerProfile;
        const expertise = Array.from(
          new Set([
            ...(tp?.subjectExpertise || []),
            ...(tp?.specialization ? [tp.specialization] : []),
            ...(tr.skills || []).filter((s) => s.isSpecial).map((s) => s.name),
          ]),
        );
        return {
          trainerId: tr.id,
          name: tr.fullName,
          designation: tp?.roleTitle || '',
          organization: tp?.organization || tr.organization || '',
          subjectExpertise: expertise,
          subjectAnalyses: tr.trainerCompetencyAnalyses.map((sa) => ({
            subject: sa.subject,
            category: sa.category,
            informationScore: sa.informationScore,
            suitableToTeach: sa.suitableToTeach,
          })),
          subjectFeedbackAnalyses: tr.trainerFeedbackAnalyses
            .filter((fa) => fa.subject !== 'ALL')
            .map((fa) => ({
              subject: fa.subject,
              feedbackScore: fa.feedbackScore,
              feedbackCount: fa.feedbackCount,
              dataSufficiency: fa.dataSufficiency,
            })),
          activeTraineeCount: activeByTrainer.get(tr.id)?.size || 0,
          operationalTarget: tp?.targetActiveTrainees ?? 18,
        };
      }),
      existingAssignments: traineeExisting.map((a) => ({
        trainerId: a.trainerId,
        subject: a.subject,
        status: a.status,
      })),
    };

    const result = await this.pythonBridge.runTask<{
      traineeId: string;
      recommendations: any[];
      awaitingAllocation: boolean;
    }>('match_trainee', matchInput);

    return {
      recommendations: result.recommendations || [],
      awaitingAllocation: Boolean(result.awaitingAllocation),
      assignments: traineeExisting.map((a) => ({
        id: a.id,
        trainerId: a.trainerId,
        trainerName: a.trainer?.fullName || null,
        designation: a.trainer?.trainerProfile?.roleTitle || null,
        organization: a.trainer?.trainerProfile?.organization || null,
        subject: a.subject,
        category: a.category,
        trainerSuitabilityScore: a.trainerSuitabilityScore,
        compatibilityScore: a.compatibilityScore,
        matchingExplanation: a.matchingExplanation,
        status: a.status,
        assignedAt: a.assignedAt,
      })),
    };
  }

  async allocateTrainer(input: {
    traineeId: string;
    trainerId?: string | null;
    subject: string;
    category?: string;
    overrideReason?: string;
  }) {
    const subject = (input.subject || '').trim();
    if (!input.traineeId || !subject) {
      throw new BadRequestException('traineeId and subject are required.');
    }

    const trainee = await this.prisma.user.findUnique({
      where: { id: input.traineeId },
      select: { id: true, role: true, accountStatus: true },
    });
    if (!trainee || trainee.role !== 'TRAINEE' || trainee.accountStatus !== 'ACTIVE') {
      throw new NotFoundException('Active trainee not found.');
    }

    // Keep awaiting-allocation state cleanly if no suitable trainer is provided
    if (!input.trainerId) {
      const existingAwaiting = await this.prisma.trainerTraineeAssignment.findFirst({
        where: {
          traineeId: input.traineeId,
          subject,
          status: AssignmentStatus.AWAITING_ALLOCATION,
        },
      });
      if (existingAwaiting) return existingAwaiting;

      return this.prisma.trainerTraineeAssignment.create({
        data: {
          trainerId: null,
          traineeId: input.traineeId,
          subject,
          category: input.category || 'General',
          matchingExplanation: `Awaiting suitable trainer availability for ${subject}.`,
          status: AssignmentStatus.AWAITING_ALLOCATION,
        },
      });
    }

    const trainerId = input.trainerId;
    const overrideReason = input.overrideReason?.trim() || '';

    // Trigger legitimate recalculation if competency record is missing
    const existingTrainerInfo = await this.prisma.trainerCompetencyAnalysis.findUnique({
      where: { trainerId_subject: { trainerId, subject } },
    });
    if (!existingTrainerInfo) {
      await this.trainerCompetency.safeRecalculateAllForTrainer(trainerId);
    }
    const existingTraineeComp = await this.prisma.traineeCompetencyAnalysis.findUnique({
      where: { traineeId_subject: { traineeId: input.traineeId, subject } },
    });
    if (!existingTraineeComp) {
      await this.traineeCompetency.safeRecalculateForTrainee(input.traineeId);
    }

    return this.prisma.$transaction(
      async (tx) => {
        // Advisory transaction lock on (traineeId, subject) prevents concurrent allocation to different trainers
        await tx.$queryRaw`
          SELECT pg_advisory_xact_lock(
            hashtext(${input.traineeId}),
            hashtext(${subject})
          )
        `;

        const trainer = await tx.user.findUnique({
          where: { id: trainerId },
          include: { trainerProfile: true },
        });
        if (!trainer || trainer.role !== 'TRAINER' || trainer.accountStatus !== 'ACTIVE') {
          throw new NotFoundException('Active trainer not found.');
        }

        // Ensure TrainerProfile exists before locking row
        await tx.trainerProfile.upsert({
          where: { userId: trainerId },
          create: { userId: trainerId },
          update: {},
        });

        // Row-level lock on trainer_profiles prevents concurrent allocations from exceeding 20
        await tx.$queryRaw`SELECT id FROM trainer_profiles WHERE "userId" = ${trainerId}::uuid FOR UPDATE`;

        const duplicate = await tx.trainerTraineeAssignment.findFirst({
          where: {
            traineeId: input.traineeId,
            subject,
            status: AssignmentStatus.ACTIVE,
          },
        });
        if (duplicate) {
          throw new ConflictException(`Trainee already has an active trainer assignment for ${subject}.`);
        }

        const activeRows = await tx.trainerTraineeAssignment.findMany({
          where: { trainerId, status: AssignmentStatus.ACTIVE },
          select: { traineeId: true },
        });
        const distinctActiveTrainees = new Set(activeRows.map((r) => r.traineeId));
        if (!distinctActiveTrainees.has(input.traineeId) && distinctActiveTrainees.size >= MAX_ACTIVE_TRAINEES) {
          throw new BadRequestException(
            `Trainer capacity reached: maximum ${MAX_ACTIVE_TRAINEES} active trainees allowed.`,
          );
        }

        const [trainerInfo, trainerFeedback, traineeComp] = await Promise.all([
          tx.trainerCompetencyAnalysis.findUnique({
            where: { trainerId_subject: { trainerId, subject } },
          }),
          tx.trainerFeedbackAnalysis.findUnique({
            where: { trainerId_subject: { trainerId, subject } },
          }),
          tx.traineeCompetencyAnalysis.findUnique({
            where: { traineeId_subject: { traineeId: input.traineeId, subject } },
          }),
        ]);

        const trainerSuitable = Boolean(trainerInfo && trainerInfo.suitableToTeach);
        if (!trainerSuitable && !overrideReason) {
          throw new BadRequestException(
            trainerInfo
              ? `Trainer does not meet subject-specific suitability criteria for ${subject}. Provide an overrideReason to force assignment.`
              : `Trainer competency analysis is unavailable for ${subject}. Provide an overrideReason to force assignment.`,
          );
        }

        const canonical = await this.resolveCanonicalPairScore({
          subject,
          category: input.category || traineeComp?.category || trainerInfo?.category || 'General',
          subjectExpertise: Array.isArray(trainer.trainerProfile?.subjectExpertise)
            ? trainer.trainerProfile.subjectExpertise
            : [],
          trainerInfo,
          trainerFeedback,
          traineeComp,
          activeTraineeCount: distinctActiveTrainees.size,
          operationalTarget: null,
          alreadyAssignedTrainee: distinctActiveTrainees.has(input.traineeId),
          overrideReason,
          isReassignment: false,
        });

        // Close any prior AWAITING_ALLOCATION row for this trainee & subject
        await tx.trainerTraineeAssignment.updateMany({
          where: {
            traineeId: input.traineeId,
            subject,
            status: AssignmentStatus.AWAITING_ALLOCATION,
          },
          data: { status: AssignmentStatus.REASSIGNED, reassignedAt: new Date() },
        });

        return tx.trainerTraineeAssignment.create({
          data: {
            trainerId,
            traineeId: input.traineeId,
            subject,
            category: input.category || traineeComp?.category || trainerInfo?.category || 'General',
            trainerInformationScore: canonical.infoScore,
            trainerFeedbackScore: canonical.fbScore,
            trainerSuitabilityScore: canonical.suitabilityScore,
            traineeCompetencyScore: canonical.traineeScore,
            compatibilityScore: canonical.compatibilityScore,
            matchingExplanation: canonical.explanation,
            status: AssignmentStatus.ACTIVE,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    ).then((created) => {
      this.events?.emit({
        type: 'trainer.assigned',
        entityId: created.id,
        targetUserIds: [trainerId, input.traineeId],
        targetRoles: ['ADMIN', 'TRAINER', 'TRAINEE'],
        meta: { assignmentId: created.id, trainerId, traineeId: input.traineeId, subject },
      });
      return created;
    });
  }

  async reassignTrainee(assignmentId: string, newTrainerId: string, overrideReason?: string) {
    if (!newTrainerId) {
      throw new BadRequestException('Target trainerId is required for reassignment.');
    }

    const preExisting = await this.prisma.trainerTraineeAssignment.findUnique({
      where: { id: assignmentId },
    });
    if (!preExisting) throw new NotFoundException('Assignment not found.');
    if (preExisting.status !== AssignmentStatus.ACTIVE) {
      throw new BadRequestException('Only ACTIVE assignments can be reassigned.');
    }
    if (preExisting.trainerId === newTrainerId) {
      return preExisting;
    }

    const cleanOverride = overrideReason?.trim() || '';
    const preTrainerInfo = await this.prisma.trainerCompetencyAnalysis.findUnique({
      where: { trainerId_subject: { trainerId: newTrainerId, subject: preExisting.subject } },
    });
    if (!preTrainerInfo) {
      await this.trainerCompetency.safeRecalculateAllForTrainer(newTrainerId);
    }

    return this.prisma.$transaction(
      async (tx) => {
        // Consistent lock order: lock (traineeId, subject) first, then destination trainer row
        await tx.$queryRaw`
          SELECT pg_advisory_xact_lock(
            hashtext(${preExisting.traineeId}),
            hashtext(${preExisting.subject})
          )
        `;

        const existing = await tx.trainerTraineeAssignment.findUnique({
          where: { id: assignmentId },
        });
        if (!existing || existing.status !== AssignmentStatus.ACTIVE) {
          throw new ConflictException('Assignment is no longer active.');
        }

        const newTrainer = await tx.user.findUnique({
          where: { id: newTrainerId },
          include: { trainerProfile: true },
        });
        if (!newTrainer || newTrainer.role !== 'TRAINER' || newTrainer.accountStatus !== 'ACTIVE') {
          throw new NotFoundException('Target active trainer not found.');
        }

        await tx.trainerProfile.upsert({
          where: { userId: newTrainerId },
          create: { userId: newTrainerId },
          update: {},
        });

        await tx.$queryRaw`SELECT id FROM trainer_profiles WHERE "userId" = ${newTrainerId}::uuid FOR UPDATE`;

        const activeRows = await tx.trainerTraineeAssignment.findMany({
          where: { trainerId: newTrainerId, status: AssignmentStatus.ACTIVE },
          select: { traineeId: true },
        });
        const distinctActiveTrainees = new Set(activeRows.map((r) => r.traineeId));
        if (!distinctActiveTrainees.has(existing.traineeId) && distinctActiveTrainees.size >= MAX_ACTIVE_TRAINEES) {
          throw new BadRequestException(
            `Target trainer capacity reached: maximum ${MAX_ACTIVE_TRAINEES} active trainees allowed.`,
          );
        }

        const [trainerInfo, trainerFeedback, traineeComp] = await Promise.all([
          tx.trainerCompetencyAnalysis.findUnique({
            where: { trainerId_subject: { trainerId: newTrainerId, subject: existing.subject } },
          }),
          tx.trainerFeedbackAnalysis.findUnique({
            where: { trainerId_subject: { trainerId: newTrainerId, subject: existing.subject } },
          }),
          tx.traineeCompetencyAnalysis.findUnique({
            where: { traineeId_subject: { traineeId: existing.traineeId, subject: existing.subject } },
          }),
        ]);

        const trainerSuitable = Boolean(trainerInfo && trainerInfo.suitableToTeach);
        if (!trainerSuitable && !cleanOverride) {
          throw new BadRequestException(
            `Target trainer does not meet suitability criteria for ${existing.subject}. Provide an overrideReason to reassign.`,
          );
        }

        const canonical = await this.resolveCanonicalPairScore({
          subject: existing.subject,
          category: existing.category,
          subjectExpertise: Array.isArray(newTrainer.trainerProfile?.subjectExpertise)
            ? newTrainer.trainerProfile.subjectExpertise
            : [],
          trainerInfo,
          trainerFeedback,
          traineeComp,
          activeTraineeCount: distinctActiveTrainees.size,
          operationalTarget: null,
          alreadyAssignedTrainee: distinctActiveTrainees.has(existing.traineeId),
          overrideReason: cleanOverride,
          isReassignment: true,
        });

        // Conditionally transition old assignment inside the same transaction AFTER all checks pass
        const transitioned = await tx.trainerTraineeAssignment.updateMany({
          where: {
            id: assignmentId,
            status: AssignmentStatus.ACTIVE,
          },
          data: {
            status: AssignmentStatus.REASSIGNED,
            reassignedAt: new Date(),
          },
        });
        if (transitioned.count !== 1) {
          throw new ConflictException('Assignment is no longer active.');
        }

        return tx.trainerTraineeAssignment.create({
          data: {
            trainerId: newTrainerId,
            traineeId: existing.traineeId,
            subject: existing.subject,
            category: existing.category,
            trainerInformationScore: canonical.infoScore,
            trainerFeedbackScore: canonical.fbScore,
            trainerSuitabilityScore: canonical.suitabilityScore,
            traineeCompetencyScore: canonical.traineeScore,
            compatibilityScore: canonical.compatibilityScore,
            matchingExplanation: canonical.explanation,
            status: AssignmentStatus.ACTIVE,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    ).then((reassigned) => {
      this.events?.emit({
        type: 'trainer.reassigned',
        entityId: reassigned.id,
        targetUserIds: [newTrainerId, preExisting.traineeId, ...(preExisting.trainerId ? [preExisting.trainerId] : [])],
        targetRoles: ['ADMIN', 'TRAINER', 'TRAINEE'],
        meta: {
          assignmentId: reassigned.id,
          previousAssignmentId: assignmentId,
          trainerId: newTrainerId,
          traineeId: preExisting.traineeId,
          subject: preExisting.subject,
        },
      });
      return reassigned;
    });
  }

  async getTrainerOverview(trainerId: string) {
    const [trainerProfile, infoAnalyses, feedbackAnalyses, activeAssignments, activities] =
      await Promise.all([
        this.prisma.trainerProfile.findUnique({ where: { userId: trainerId } }),
        this.prisma.trainerCompetencyAnalysis.findMany({ where: { trainerId } }),
        this.prisma.trainerFeedbackAnalysis.findMany({ where: { trainerId, subject: 'ALL' } }),
        this.prisma.trainerTraineeAssignment.findMany({
          where: { trainerId, status: AssignmentStatus.ACTIVE },
          include: {
            trainee: {
              select: {
                id: true,
                fullName: true,
                traineeCompetencyAnalyses: true,
              },
            },
          },
        }),
        this.prisma.learningActivityAssignment.findMany({
          where: { trainerId },
        }),
      ]);

    const distinctTraineeIds = new Set(activeAssignments.map((a) => a.traineeId));
    const totalAssignedTrainees = distinctTraineeIds.size;
    const maxCap = Math.min(MAX_ACTIVE_TRAINEES, trainerProfile?.maxActiveTrainees || MAX_ACTIVE_TRAINEES);
    const operationalTarget = Math.max(15, Math.min(maxCap, trainerProfile?.targetActiveTrainees || 18));
    const availableCapacity = Math.max(0, maxCap - totalAssignedTrainees);

    const pendingActivities = activities.filter((a) => a.status !== LearningActivityStatus.COMPLETED).length;
    const completedActivities = activities.filter((a) => a.status === LearningActivityStatus.COMPLETED).length;

    let requiringAttention = 0;
    const seenNeedAttention = new Set<string>();
    for (const a of activeAssignments) {
      if (seenNeedAttention.has(a.traineeId)) continue;
      const hasGap = a.trainee.traineeCompetencyAnalyses.some(
        (tc) => tc.proficiencyStatus === 'MAJOR_GAP' || tc.proficiencyStatus === 'MINOR_GAP',
      );
      if (hasGap) {
        requiringAttention += 1;
        seenNeedAttention.add(a.traineeId);
      }
    }

    const avgInfoScore =
      infoAnalyses.length > 0
        ? Math.round(infoAnalyses.reduce((s, r) => s + r.informationScore, 0) / infoAnalyses.length)
        : 0;
    const overallFb = feedbackAnalyses[0] || null;

    return {
      totalAssignedTrainees,
      activeLearners: totalAssignedTrainees,
      availableCapacity,
      maxActiveTrainees: maxCap,
      operationalTarget,
      learningActivitiesPending: pendingActivities,
      learningActivitiesCompleted: completedActivities,
      traineesRequiringAttention: requiringAttention,
      informationScore: avgInfoScore,
      feedbackScore: overallFb?.feedbackScore ?? null,
      feedbackSufficiency: overallFb?.dataSufficiency || 'INSUFFICIENT_DATA',
      suitabilityScore:
        overallFb?.feedbackScore != null
          ? Math.round(avgInfoScore * 0.7 + overallFb.feedbackScore * 0.3)
          : Math.round(avgInfoScore * 0.7),
    };
  }

  async getTrainerAssignedTrainees(trainerId: string) {
    const assignments = await this.prisma.trainerTraineeAssignment.findMany({
      where: { trainerId, status: AssignmentStatus.ACTIVE },
      include: {
        trainee: {
          select: {
            id: true,
            fullName: true,
            email: true,
            organization: true,
            profile: { select: { division: { select: { name: true } }, officeLocation: true } },
            traineeProfile: true,
            traineeCompetencyAnalyses: true,
            enrollments: {
              where: { status: { not: 'DROPPED' } },
              select: { courseId: true, completionPercentage: true, status: true, course: { select: { title: true } } },
            },
          },
        },
      },
      orderBy: { assignedAt: 'desc' },
    });

    const activities = await this.prisma.learningActivityAssignment.findMany({
      where: { trainerId },
      orderBy: { createdAt: 'desc' },
    });

    return assignments.map((a) => {
      const traineeComps = a.trainee.traineeCompetencyAnalyses;
      const subjectComp = traineeComps.find((c) => c.subject.toLowerCase() === a.subject.toLowerCase());
      const gaps = traineeComps.flatMap((c) => c.competencyGaps);
      const traineeActivities = activities.filter((act) => act.traineeId === a.traineeId);
      const avgProgress =
        a.trainee.enrollments.length > 0
          ? Math.round(
              a.trainee.enrollments.reduce((s, e) => s + e.completionPercentage, 0) /
                a.trainee.enrollments.length,
            )
          : Math.round(subjectComp?.learningProgress || 0);

      return {
        assignmentId: a.id,
        traineeId: a.traineeId,
        traineeName: a.trainee.fullName,
        email: a.trainee.email,
        division: a.trainee.profile?.division?.name || a.trainee.traineeProfile?.stationOffice || a.trainee.organization || 'IMD Station',
        designation: a.trainee.traineeProfile?.designation || 'Trainee Officer',
        assignedSubject: a.subject,
        category: a.category,
        competencyScore: subjectComp?.competencyScore ?? null,
        knowledgeLevel: subjectComp?.knowledgeLevel || 'Unassessed',
        proficiencyStatus: subjectComp?.proficiencyStatus || 'INSUFFICIENT_DATA',
        learningProgress: avgProgress,
        learningGaps: gaps,
        compatibilityScore: a.compatibilityScore,
        trainerSuitabilityScore: a.trainerSuitabilityScore,
        allocationReason: a.matchingExplanation,
        assignedAt: a.assignedAt,
        activities: traineeActivities.map((act) => ({
          id: act.id,
          title: act.title,
          description: act.description,
          courseId: act.courseId,
          materialId: act.materialId,
          dueDate: act.dueDate,
          status: act.status,
          completedAt: act.completedAt,
          createdAt: act.createdAt,
        })),
      };
    });
  }

  async assignLearningActivity(
    trainerId: string,
    input: {
      traineeId: string;
      title: string;
      description?: string;
      courseId?: string;
      materialId?: string;
      dueDate?: string;
    },
  ) {
    if (!input.traineeId || !input.title?.trim()) {
      throw new BadRequestException('traineeId and activity title are required.');
    }

    const assignment = await this.prisma.trainerTraineeAssignment.findFirst({
      where: { trainerId, traineeId: input.traineeId, status: AssignmentStatus.ACTIVE },
    });
    if (!assignment) {
      throw new ForbiddenException('You can only assign learning activities to trainees allocated to you.');
    }

    const created = await this.prisma.learningActivityAssignment.create({
      data: {
        trainerId,
        traineeId: input.traineeId,
        courseId: input.courseId || null,
        materialId: input.materialId || null,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        status: LearningActivityStatus.PENDING,
      },
    });

    await this.traineeCompetency.safeRecalculateForTrainee(input.traineeId);
    this.events?.emit({
      type: 'learning-activity.updated',
      entityId: created.id,
      targetUserIds: [trainerId, input.traineeId],
      targetRoles: ['ADMIN', 'TRAINER', 'TRAINEE'],
      meta: { activityId: created.id, traineeId: input.traineeId, trainerId },
    });
    return created;
  }

  async getTraineeLearningActivities(traineeId: string) {
    const items = await this.prisma.learningActivityAssignment.findMany({
      where: { traineeId },
      include: {
        trainer: { select: { id: true, fullName: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    return items.map((act) => ({
      id: act.id,
      trainerId: act.trainerId,
      trainerName: act.trainer.fullName,
      courseId: act.courseId,
      materialId: act.materialId,
      title: act.title,
      description: act.description,
      dueDate: act.dueDate,
      status: act.status,
      completedAt: act.completedAt,
      createdAt: act.createdAt,
    }));
  }

  async updateLearningActivityStatus(
    userId: string,
    role: string,
    activityId: string,
    status: LearningActivityStatus,
  ) {
    const existing = await this.prisma.learningActivityAssignment.findUnique({
      where: { id: activityId },
    });
    if (!existing) throw new NotFoundException('Learning activity not found.');

    if (
      role !== 'ADMIN' &&
      existing.traineeId !== userId &&
      existing.trainerId !== userId
    ) {
      throw new ForbiddenException('You do not have permission to update this learning activity.');
    }

    const updated = await this.prisma.learningActivityAssignment.update({
      where: { id: activityId },
      data: {
        status,
        completedAt: status === LearningActivityStatus.COMPLETED ? new Date() : null,
      },
    });

    await this.traineeCompetency.safeRecalculateForTrainee(existing.traineeId);
    this.events?.emit({
      type: 'learning-activity.updated',
      entityId: updated.id,
      targetUserIds: [existing.trainerId, existing.traineeId],
      targetRoles: ['ADMIN', 'TRAINER', 'TRAINEE'],
      meta: { activityId: updated.id, status: updated.status, traineeId: existing.traineeId },
    });
    return updated;
  }

  async getTraineeCompetencyOverview(traineeId: string) {
    let analyses = await this.prisma.traineeCompetencyAnalysis.findMany({
      where: { traineeId },
      orderBy: { subject: 'asc' },
    });
    if (analyses.length === 0) {
      await this.traineeCompetency.safeRecalculateForTrainee(traineeId);
      analyses = await this.prisma.traineeCompetencyAnalysis.findMany({
        where: { traineeId },
        orderBy: { subject: 'asc' },
      });
    }
    return analyses;
  }

  async getAdminCompetencyOverview() {
    const [
      competencies,
      trainerProfiles,
      trainerInfoRows,
      trainerFeedbackRows,
      traineeAnalyses,
      totalTraineesCount,
      assignments,
      activities,
      allTrainees,
    ] = await Promise.all([
      this.prisma.competency.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.trainerProfile.findMany({
        where: { user: { role: 'TRAINER', accountStatus: 'ACTIVE' } },
        include: { user: { select: { id: true, fullName: true } } },
      }),
      this.prisma.trainerCompetencyAnalysis.findMany({
        include: { trainer: { select: { id: true, fullName: true } } },
        orderBy: [{ subject: 'asc' }, { informationScore: 'desc' }],
      }),
      this.prisma.trainerFeedbackAnalysis.findMany({
        include: { trainer: { select: { id: true, fullName: true } } },
        orderBy: [{ subject: 'asc' }, { calculatedAt: 'desc' }],
      }),
      this.prisma.traineeCompetencyAnalysis.findMany(),
      this.prisma.user.count({ where: { role: 'TRAINEE', accountStatus: 'ACTIVE' } }),
      this.prisma.trainerTraineeAssignment.findMany({
        include: {
          trainer: { select: { id: true, fullName: true } },
          trainee: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.learningActivityAssignment.findMany(),
      this.prisma.user.findMany({
        where: { role: 'TRAINEE', accountStatus: 'ACTIVE' },
        select: { id: true, fullName: true },
      }),
    ]);

    const activeAssignments = assignments.filter((a) => a.status === AssignmentStatus.ACTIVE);
    const awaitingAssignments = assignments.filter((a) => a.status === AssignmentStatus.AWAITING_ALLOCATION);

    const activeByTrainer = new Map<string, Set<string>>();
    for (const a of activeAssignments) {
      if (!a.trainerId) continue;
      if (!activeByTrainer.has(a.trainerId)) activeByTrainer.set(a.trainerId, new Set());
      activeByTrainer.get(a.trainerId)!.add(a.traineeId);
    }

    const trainersEvaluatedSet = new Set(trainerInfoRows.map((r) => r.trainerId));
    const avgTrainerInfoScore =
      trainerInfoRows.length > 0
        ? Math.round(trainerInfoRows.reduce((s, r) => s + r.informationScore, 0) / trainerInfoRows.length)
        : 0;

    const overallFeedbackRows = trainerFeedbackRows.filter((f) => f.subject === 'ALL');
    const sufficientFeedback = overallFeedbackRows.filter((f) => f.feedbackScore !== null);
    const avgTrainerFeedbackScore =
      sufficientFeedback.length > 0
        ? Math.round(
            sufficientFeedback.reduce((s, f) => s + (f.feedbackScore || 0), 0) /
              sufficientFeedback.length,
          )
        : null;

    const feedbackCoveragePct =
      trainerProfiles.length > 0
        ? Math.round((sufficientFeedback.length / trainerProfiles.length) * 100)
        : 0;

    const measuredTraineeRows = traineeAnalyses.filter((t) => t.competencyScore !== null);
    const assessedTraineeIds = new Set(measuredTraineeRows.map((t) => t.traineeId));
    const insufficientTraineeIds = new Set(
      traineeAnalyses
        .filter((t) => t.dataSufficiency === 'INSUFFICIENT_DATA' && !assessedTraineeIds.has(t.traineeId))
        .map((t) => t.traineeId),
    );

    const avgTraineeCompetency =
      measuredTraineeRows.length > 0
        ? Math.round(
            measuredTraineeRows.reduce((s, t) => s + (t.competencyScore || 0), 0) /
              measuredTraineeRows.length,
          )
        : 0;

    // Build subject-level breakdown cleanly separating trainee competency from trainer coverage
    const subjectNames = Array.from(
      new Set([
        ...competencies.map((c) => c.name),
        ...traineeAnalyses.map((t) => t.subject),
      ]),
    );

    const subjectBreakdown = subjectNames.map((subjectName) => {
      const compDef = competencies.find((c) => c.name.toLowerCase() === subjectName.toLowerCase());
      const traineeRowsForSubj = traineeAnalyses.filter(
        (t) => t.subject.toLowerCase() === subjectName.toLowerCase(),
      );
      const measuredForSubj = traineeRowsForSubj.filter((t) => t.competencyScore !== null);
      const avgLevel =
        measuredForSubj.length > 0
          ? Math.round(
              measuredForSubj.reduce((s, t) => s + (t.competencyScore || 0), 0) /
                measuredForSubj.length,
            )
          : null;
      const targetScore = traineeRowsForSubj[0]?.targetScore || 80;

      const suitableTrainers = trainerInfoRows.filter(
        (tr) => tr.subject.toLowerCase() === subjectName.toLowerCase() && tr.suitableToTeach,
      );
      const trainersWithSeats = suitableTrainers.filter(
        (tr) => (activeByTrainer.get(tr.trainerId)?.size || 0) < MAX_ACTIVE_TRAINEES,
      );

      let gapStatus: 'None' | 'Minor' | 'Major' | 'Insufficient Data' = 'Insufficient Data';
      let recommendation:
        | 'Maintain'
        | 'Assign mentors'
        | 'Add specialized trainer'
        | 'Review assessment'
        | 'Awaiting trainer availability' = 'Review assessment';

      if (avgLevel === null) {
        gapStatus = 'Insufficient Data';
        recommendation =
          suitableTrainers.length === 0
            ? 'Add specialized trainer'
            : trainersWithSeats.length === 0
            ? 'Awaiting trainer availability'
            : 'Review assessment';
      } else if (avgLevel >= targetScore) {
        gapStatus = 'None';
        recommendation = 'Maintain';
      } else if (targetScore - avgLevel <= 10) {
        gapStatus = 'Minor';
        if (suitableTrainers.length === 0) recommendation = 'Add specialized trainer';
        else if (trainersWithSeats.length === 0) recommendation = 'Awaiting trainer availability';
        else recommendation = 'Assign mentors';
      } else {
        gapStatus = 'Major';
        if (suitableTrainers.length === 0) recommendation = 'Add specialized trainer';
        else if (trainersWithSeats.length === 0) recommendation = 'Awaiting trainer availability';
        else recommendation = 'Assign mentors';
      }

      return {
        id: compDef?.id || subjectName,
        subject: subjectName,
        category: compDef?.category || traineeRowsForSubj[0]?.category || 'Core Meteorology',
        traineesMapped: traineeRowsForSubj.length,
        measuredCount: measuredForSubj.length,
        averageLevel: avgLevel,
        targetScore,
        gapStatus,
        recommendation,
        suitableTrainersCount: suitableTrainers.length,
        availableTrainersCount: trainersWithSeats.length,
      };
    });

    const meetsCount = subjectBreakdown.filter((s) => s.gapStatus === 'None').length;
    const minorCount = subjectBreakdown.filter((s) => s.gapStatus === 'Minor').length;
    const majorCount = subjectBreakdown.filter((s) => s.gapStatus === 'Major').length;
    const insufficientSubjCount = subjectBreakdown.filter(
      (s) => s.gapStatus === 'Insufficient Data',
    ).length;
    const measuredSubjectsCount = meetsCount + minorCount + majorCount;

    const totalTrainerCapacitySeats = trainerProfiles.length * MAX_ACTIVE_TRAINEES;
    const usedSeats = activeAssignments.length;
    const trainerCapacityUtilizationPct =
      totalTrainerCapacitySeats > 0
        ? Math.round((usedSeats / totalTrainerCapacitySeats) * 100)
        : 0;
    const trainersAtMaxCapacity = trainerProfiles.filter(
      (tp) => (activeByTrainer.get(tp.userId)?.size || 0) >= MAX_ACTIVE_TRAINEES,
    ).length;

    const completedActivities = activities.filter(
      (a) => a.status === LearningActivityStatus.COMPLETED,
    ).length;
    const learningActivityCompletionRate =
      activities.length > 0 ? Math.round((completedActivities / activities.length) * 100) : 0;

    const subjectsCoveredByTrainers = subjectBreakdown.filter(
      (s) => s.suitableTrainersCount > 0,
    ).length;

    return {
      kpis: {
        organizationalCapacity: avgTraineeCompetency,
        domainsCovered: subjectBreakdown.length,
        skillGapsOpen: minorCount + majorCount,
        subjectsOnTarget: meetsCount,
        subjectsWithTrainer: subjectsCoveredByTrainers,
        totalSubjectsEvaluated: subjectBreakdown.length,
        activeTrainersCount: trainerProfiles.length,
        traineesAssessed: assessedTraineeIds.size,
        totalEligibleTrainees: totalTraineesCount,
        assessedPercentage:
          totalTraineesCount > 0
            ? Math.round((assessedTraineeIds.size / totalTraineesCount) * 100)
            : 0,
        insufficientDataTrainees: insufficientTraineeIds.size,
      },
      organizationalMetrics: {
        totalTrainersEvaluated: trainersEvaluatedSet.size,
        totalTraineesEvaluated: assessedTraineeIds.size,
        avgTrainerInformationScore: avgTrainerInfoScore,
        avgTrainerFeedbackScore,
        avgTraineeCompetency,
        subjectsCoveredByTrainers,
        subjectsWithTrainerShortage: subjectBreakdown.length - subjectsCoveredByTrainers,
        totalActiveAssignments: activeAssignments.length,
        traineesAwaitingAllocation: awaitingAssignments.length,
        trainerCapacityUtilizationPct,
        trainersAtMaxCapacity,
        learningActivityCompletionRate,
        feedbackCoveragePct,
      },
      gapDistribution: {
        meetsTargetCount: meetsCount,
        minorGapCount: minorCount,
        majorGapCount: majorCount,
        insufficientDataCount: insufficientSubjCount,
        meetsTargetPct:
          measuredSubjectsCount > 0 ? Math.round((meetsCount / measuredSubjectsCount) * 100) : 0,
        minorGapPct:
          measuredSubjectsCount > 0 ? Math.round((minorCount / measuredSubjectsCount) * 100) : 0,
        majorGapPct:
          measuredSubjectsCount > 0 ? Math.round((majorCount / measuredSubjectsCount) * 100) : 0,
      },
      subjectBreakdown,
      trainerCapacities: trainerProfiles.map((tp) => {
        const used = activeByTrainer.get(tp.userId)?.size || 0;
        return {
          trainerId: tp.userId,
          trainerName: tp.user.fullName,
          specialization: tp.specialization,
          activeTraineeCount: used,
          maxActiveTrainees: MAX_ACTIVE_TRAINEES,
          availableSeats: Math.max(0, MAX_ACTIVE_TRAINEES - used),
        };
      }),
      traineesList: allTrainees.map((t) => ({ id: t.id, name: t.fullName })),
      recentAssignments: assignments.slice(0, 20).map((a) => ({
        id: a.id,
        trainerId: a.trainerId,
        trainerName: a.trainer?.fullName || null,
        traineeId: a.traineeId,
        traineeName: a.trainee.fullName,
        subject: a.subject,
        status: a.status,
        compatibilityScore: a.compatibilityScore,
        assignedAt: a.assignedAt,
      })),
      trainerInformationAnalyses: trainerInfoRows.map((r) => ({
        id: r.id,
        trainerId: r.trainerId,
        trainerName: (r as any).trainer?.fullName || '',
        subject: r.subject,
        category: r.category,
        informationScore: r.informationScore,
        suitableToTeach: r.suitableToTeach,
        supportingEvidence: r.supportingEvidence,
        missingInformation: r.missingInformation || [],
        calculatedAt: r.calculatedAt,
      })),
      trainerFeedbackAnalyses: trainerFeedbackRows.map((r) => ({
        id: r.id,
        trainerId: r.trainerId,
        trainerName: (r as any).trainer?.fullName || '',
        subject: r.subject,
        feedbackScore: r.feedbackScore,
        feedbackCount: r.feedbackCount,
        teachingClarityLevel: r.teachingClarityLevel,
        subjectExplanationLevel: r.subjectExplanationLevel,
        practicalExplanationLevel: r.practicalExplanationLevel,
        doubtClarificationLevel: r.doubtClarificationLevel,
        sentimentBreakdown: r.sentimentBreakdown,
        dataSufficiency: r.dataSufficiency,
        calculatedAt: r.calculatedAt,
      })),
    };
  }
}
