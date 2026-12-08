import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { AssignmentStatus, LearningActivityStatus, MaterialCollection, Role } from '@prisma/client';
import { CompetencyPythonBridge } from './competency-python.bridge';
import { TrainerCompetencyService } from './trainer-competency.service';
import { TraineeCompetencyService } from './trainee-competency.service';
import { MatchingService } from './matching.service';
import { CompetencyController } from './competency.controller';
import { TraineeService } from '../trainee/trainee.service';
import { TrainerService } from '../trainer/trainer.service';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';

describe('Dual Competency Engine & Matching Module', () => {
  const bridge = new CompetencyPythonBridge();

  describe('Trainer & Trainee Competency Services with Python Bridge', () => {
    it('evaluates trainer information and feedback scores independently', async () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'tr-1',
            role: Role.TRAINER,
            organization: 'IMD',
            trainerProfile: {
              roleTitle: 'Senior Scientist',
              specialization: 'Radar Meteorology',
              degreeSpecialization: 'Atmospheric Physics',
              organization: 'IMD',
              yearsExperience: 12,
              subjectExpertise: ['Radar Meteorology'],
              primaryCourseName: 'Doppler Radar Basics',
              primaryCourseCategoryId: 'cat-1',
              onboardingCompleted: true,
            },
            qualifications: [{ degree: 'Ph.D. Meteorology', institution: 'IIT Delhi' }],
            skills: [{ name: 'Doppler Radar', isSpecial: false }],
            authoredCourses: [],
            assignedCourses: [],
          }),
        },
        competency: {
          findMany: jest.fn().mockResolvedValue([{ name: 'Radar Meteorology', category: 'Radar' }]),
        },
        courseCategory: {
          findMany: jest.fn().mockResolvedValue([{ id: 'cat-1', name: 'Radar' }]),
        },
        trainerCompetencyAnalysis: {
          upsert: jest.fn(async ({ create }) => create),
        },
        courseFeedback: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'fb-1',
              rating: 5,
              metrics: { teachingClarity: 5, subjectExplanation: 5, practicalExplanation: 4, doubtClarification: 5 },
              comment: 'Very clear explanation with helpful practical radar demos.',
              feedbackSource: 'COURSE_ENROLLMENT',
              course: { title: 'Doppler Radar Basics', category: { name: 'Radar' }, competencies: [] },
            },
            {
              id: 'fb-2',
              rating: 4,
              metrics: { teachingClarity: 4, subjectExplanation: 5, practicalExplanation: 4, doubtClarification: 4 },
              comment: 'Clear concepts and practical exercises.',
              feedbackSource: 'TRAINER_LIBRARY',
              course: { title: 'Doppler Radar Basics', category: { name: 'Radar' }, competencies: [] },
            },
          ]),
        },
        trainerFeedbackAnalysis: {
          deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
          upsert: jest.fn(async ({ create }) => create),
        },
      };

      const trainerService = new TrainerCompetencyService(prisma, bridge);
      const infoRes = await trainerService.recalculateForTrainer('tr-1');
      expect(infoRes).toHaveLength(1);
      expect(infoRes![0].suitableToTeach).toBe(true);
      expect(infoRes![0].informationScore).toBeGreaterThanOrEqual(75);

      const fbRes = await trainerService.recalculateFeedbackForTrainer('tr-1');
      expect(fbRes.length).toBeGreaterThanOrEqual(1);
      const overallFb = fbRes.find((r) => r.subject === 'ALL');
      expect(overallFb?.dataSufficiency).toBe('SUFFICIENT');
      expect(overallFb?.feedbackScore).toBeGreaterThanOrEqual(80);
    });

    it('sanitizes legacy schema default trainer values when onboarding is incomplete', async () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'tr-legacy',
            role: Role.TRAINER,
            organization: 'India Meteorological Department',
            trainerProfile: {
              roleTitle: 'Senior Scientist / Lead Trainer',
              specialization: 'Tropical Cyclones & Satellite Meteorology',
              degreeSpecialization: null,
              organization: 'India Meteorological Department',
              yearsExperience: 12,
              subjectExpertise: [],
              primaryCourseName: null,
              primaryCourseCategoryId: null,
              onboardingCompleted: false,
            },
            qualifications: [],
            skills: [],
            authoredCourses: [],
            assignedCourses: [],
          }),
        },
        competency: {
          findMany: jest.fn().mockResolvedValue([{ name: 'Radar Meteorology', category: 'Radar' }]),
        },
        courseCategory: { findMany: jest.fn().mockResolvedValue([]) },
        trainerCompetencyAnalysis: { upsert: jest.fn(async ({ create }) => create) },
      };

      const trainerService = new TrainerCompetencyService(prisma, bridge);
      const res = await trainerService.recalculateForTrainer('tr-legacy');
      expect(res).toHaveLength(1);
      expect(res![0].suitableToTeach).toBe(false);
      expect(res![0].informationScore).toBe(0);
      expect(res![0].missingInformation).toEqual(
        expect.arrayContaining([
          'Educational qualification and degree specialization',
          'Professional experience (years)',
          'Subject expertise',
        ]),
      );
    });

    it('attributes multi-competency course feedback to all mapped subjects without inflating overall count', async () => {
      const prisma: any = {
        courseFeedback: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'fb-multi',
              rating: 5,
              metrics: { teachingClarity: 5, subjectExplanation: 5, practicalExplanation: 5, doubtClarification: 5 },
              comment: 'Clear and practical.',
              feedbackSource: 'COURSE_ENROLLMENT',
              course: {
                title: 'Integrated Weather Course',
                category: { name: 'Meteorology' },
                competencies: [
                  { competency: { name: 'Radar Meteorology' } },
                  { competency: { name: 'NWP Modeling' } },
                ],
              },
            },
          ]),
        },
        trainerFeedbackAnalysis: {
          deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
          upsert: jest.fn(async ({ create }) => create),
        },
      };

      const trainerService = new TrainerCompetencyService(prisma, bridge);
      const res = await trainerService.recalculateFeedbackForTrainer('tr-1');
      const overall = res.find((r) => r.subject === 'ALL');
      const radar = res.find((r) => r.subject === 'Radar Meteorology');
      const nwp = res.find((r) => r.subject === 'NWP Modeling');
      expect(overall?.feedbackCount).toBe(1);
      expect(overall?.dataSufficiency).toBe('INSUFFICIENT_DATA');
      expect(overall?.feedbackScore).toBeNull();
      expect(radar?.feedbackCount).toBe(1);
      expect(nwp?.feedbackCount).toBe(1);
    });

    it('computes trainee competency from onboarding, entrance assessment, and ongoing learning', async () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'te-1',
            role: Role.TRAINEE,
            traineeProfile: {
              degreeSpecialization: 'M.Sc Physics',
              academicBackground: 'Physics & Mathematics',
              interests: ['Radar'],
              preferredSubjects: ['Radar Meteorology'],
              learningGoals: 'Improve Doppler Radar interpretation',
              previousLearningExp: '1 year trainee observer',
            },
            qualifications: [{ degree: 'M.Sc Physics', institution: 'Pune University' }],
            workExperiences: [],
            skills: [{ name: 'Python' }],
          }),
        },
        competency: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'comp-1', name: 'Radar Meteorology', category: 'Radar' },
          ]),
        },
        assessmentAttempt: {
          findFirst: jest.fn().mockResolvedValue({
            percentage: 50,
            answers: [
              { isCorrect: true, marksAwarded: 10, question: { topic: 'Radar Meteorology', points: 10 } },
              { isCorrect: false, marksAwarded: 0, question: { topic: 'Radar Meteorology', points: 10 } },
            ],
          }),
          findMany: jest.fn().mockResolvedValue([
            {
              assessmentId: 'ass-1',
              percentage: 60,
              assessment: {
                title: 'Radar Quiz 1',
                course: { title: 'Doppler Radar', category: { name: 'Radar' }, competencies: [{ competency: { name: 'Radar Meteorology' } }] },
              },
              answers: [],
            },
          ]),
        },
        courseEnrollment: {
          findMany: jest.fn().mockResolvedValue([
            {
              courseId: 'course-1',
              completionPercentage: 50,
              course: { title: 'Doppler Radar', category: { name: 'Radar' }, competencies: [{ competency: { name: 'Radar Meteorology' } }] },
            },
          ]),
        },
        studyActivity: { findMany: jest.fn().mockResolvedValue([]) },
        traineeCompetencyAnalysis: { upsert: jest.fn(async ({ create }) => create) },
        userCompetencyScore: { upsert: jest.fn(async ({ create }) => create) },
      };

      const traineeCompService = new TraineeCompetencyService(prisma, bridge);
      const saved = await traineeCompService.recalculateForTrainee('te-1');
      expect(saved).toHaveLength(1);
      expect(saved![0].dataSufficiency).toBe('SUFFICIENT');
      expect(saved![0].competencyScore).toBeLessThan(80);
      expect(['MINOR_GAP', 'MAJOR_GAP']).toContain(saved![0].proficiencyStatus);
    });
  });

  describe('MatchingService capacity enforcement & allocation rules', () => {
    const createMatching = (activeCount: number) => {
      const activeRows = Array.from({ length: activeCount }, (_, i) => ({
        traineeId: `existing-${i}`,
      }));

      const prisma: any = {
        user: {
          findUnique: jest.fn().mockImplementation(async ({ where }: any) => {
            if (where.id === 'te-new') return { id: 'te-new', role: Role.TRAINEE, accountStatus: 'ACTIVE' };
            if (where.id === 'tr-1') return { id: 'tr-1', role: Role.TRAINER, accountStatus: 'ACTIVE', trainerProfile: { userId: 'tr-1' } };
            return null;
          }),
        },
        trainerProfile: { upsert: jest.fn().mockResolvedValue({ userId: 'tr-1' }) },
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'tp-1' }]),
        trainerTraineeAssignment: {
          findUnique: jest.fn(),
          findFirst: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue(activeRows),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          create: jest.fn().mockImplementation(async ({ data }) => ({ id: 'assign-1', ...data })),
        },
        trainerCompetencyAnalysis: {
          findUnique: jest.fn().mockResolvedValue({ informationScore: 90, suitableToTeach: true, category: 'Radar' }),
        },
        trainerFeedbackAnalysis: {
          findUnique: jest.fn().mockResolvedValue({ feedbackScore: 80, dataSufficiency: 'SUFFICIENT' }),
        },
        traineeCompetencyAnalysis: {
          findUnique: jest.fn().mockResolvedValue({ competencyScore: 55, category: 'Radar' }),
        },
        learningActivityAssignment: {
          create: jest.fn().mockImplementation(async ({ data }) => ({ id: 'act-1', ...data })),
        },
        $transaction: jest.fn(async (cb: any) => cb(prisma)),
      };

      const trainerComp: any = { safeRecalculateAllForTrainer: jest.fn() };
      const traineeComp: any = { safeRecalculateForTrainee: jest.fn() };
      const service = new MatchingService(prisma, bridge, trainerComp, traineeComp);
      return { service, prisma, trainerComp };
    };

    it('allocates trainee with 70:30 suitability snapshot when seats < 20', async () => {
      const { service } = createMatching(19);
      const assigned = await service.allocateTrainer({
        traineeId: 'te-new',
        trainerId: 'tr-1',
        subject: 'Radar Meteorology',
      });
      expect(assigned.status).toBe(AssignmentStatus.ACTIVE);
      expect(assigned.trainerSuitabilityScore).toBe(87); // 90*0.7 + 80*0.3
      expect(assigned.matchingExplanation).toContain('0 of 20 seats remaining');
    });

    it('blocks allocating a 21st active trainee (hard limit 20)', async () => {
      const { service } = createMatching(20);
      await expect(
        service.allocateTrainer({
          traineeId: 'te-new',
          trainerId: 'tr-1',
          subject: 'Radar Meteorology',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('keeps trainee in AWAITING_ALLOCATION when no suitable trainer is available', async () => {
      const { service } = createMatching(20);
      const awaiting = await service.allocateTrainer({
        traineeId: 'te-new',
        trainerId: null,
        subject: 'Radar Meteorology',
      });
      expect(awaiting.status).toBe(AssignmentStatus.AWAITING_ALLOCATION);
      expect(awaiting.trainerId).toBeNull();
    });

    it('prevents duplicate active assignments for same trainee and subject', async () => {
      const { service, prisma } = createMatching(5);
      prisma.trainerTraineeAssignment.findFirst.mockResolvedValueOnce({
        id: 'existing-active',
        status: AssignmentStatus.ACTIVE,
      });
      await expect(
        service.allocateTrainer({
          traineeId: 'te-new',
          trainerId: 'tr-1',
          subject: 'Radar Meteorology',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects assigning learning activity to an unallocated trainee', async () => {
      const { service, prisma } = createMatching(1);
      prisma.trainerTraineeAssignment.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.assignLearningActivity('tr-1', {
          traineeId: 'te-other',
          title: 'Radar Lab',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects assignment when trainer competency is missing or unsuitable without overrideReason', async () => {
      const { service, prisma, trainerComp } = createMatching(2);
      prisma.trainerCompetencyAnalysis.findUnique.mockResolvedValue(null);

      await expect(
        service.allocateTrainer({
          traineeId: 'te-new',
          trainerId: 'tr-1',
          subject: 'Radar Meteorology',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(trainerComp.safeRecalculateAllForTrainer).toHaveBeenCalledWith('tr-1');
    });

    it('allows explicit Admin override without fabricating missing scores', async () => {
      const { service, prisma } = createMatching(2);
      prisma.trainerCompetencyAnalysis.findUnique.mockResolvedValue(null);
      prisma.trainerFeedbackAnalysis.findUnique.mockResolvedValue(null);

      const assigned = await service.allocateTrainer({
        traineeId: 'te-new',
        trainerId: 'tr-1',
        subject: 'Radar Meteorology',
        overrideReason: 'Emergency coastal roster coverage',
      });
      expect(assigned.trainerInformationScore).toBeNull();
      expect(assigned.trainerFeedbackScore).toBeNull();
      expect(assigned.trainerSuitabilityScore).toBeNull();
      expect(assigned.matchingExplanation).toContain('[Admin Override: Emergency coastal roster coverage]');
    });

    it('preserves existing ACTIVE assignment if reassignment fails inside transaction', async () => {
      const { service, prisma } = createMatching(20);
      prisma.trainerTraineeAssignment.findUnique.mockResolvedValue({
        id: 'assign-old',
        trainerId: 'tr-old',
        traineeId: 'te-new',
        subject: 'Radar Meteorology',
        category: 'Radar',
        status: AssignmentStatus.ACTIVE,
      });
      prisma.trainerTraineeAssignment.update = jest.fn();

      await expect(service.reassignTrainee('assign-old', 'tr-1')).rejects.toThrow(BadRequestException);
      expect(prisma.trainerTraineeAssignment.update).not.toHaveBeenCalled();
    });
  });

  describe('Feedback validation & 70% Library download threshold', () => {
    it('rejects feedback submission with missing or invalid aspect ratings', async () => {
      const prisma: any = {
        courseEnrollment: { findUnique: jest.fn() },
        course: { findUnique: jest.fn() },
      };
      const traineeService = new TraineeService(prisma, {} as any, {} as any);

      await expect(
        traineeService.submitCourseFeedback('te-1', 'c-1', {
          rating: 5,
          metrics: { teachingClarity: 5 } as any,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        traineeService.submitCourseFeedback('te-1', 'c-1', {
          rating: 6,
          metrics: {
            teachingClarity: 5,
            subjectExplanation: 5,
            practicalExplanation: 5,
            doubtClarification: 5,
          },
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('computes 70% distinct Trainer Library material download threshold accurately', async () => {
      const prisma: any = {
        course: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'c-1',
            title: 'Doppler Radar',
            author: { fullName: 'Dr. Menon' },
            category: { name: 'Radar' },
          }),
        },
        learningMaterial: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'm-1' },
            { id: 'm-2' },
            { id: 'm-3' },
            { id: 'm-4' },
            { id: 'm-5' },
          ]),
        },
        learningMaterialDownloadEvent: {
          findMany: jest.fn().mockResolvedValue([
            { materialId: 'm-1' },
            { materialId: 'm-2' },
            { materialId: 'm-3' },
            { materialId: 'm-4' },
          ]),
        },
        courseFeedback: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
      };
      const traineeService = new TraineeService(prisma, {} as any, {} as any);

      const status = await traineeService.getLibraryFeedbackStatus('te-1', 'c-1');
      expect(status.totalEligibleMaterials).toBe(5);
      expect(status.distinctDownloadedCount).toBe(4);
      expect(status.downloadRatio).toBe(0.8);
      expect(status.thresholdReached).toBe(true);
      expect(status.shouldPromptFeedback).toBe(true);
    });

    it('allows TRAINER_LIBRARY feedback without enrollment when 70% threshold is met and rejects below threshold', async () => {
      const prisma: any = {
        course: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'c-1',
            title: 'Doppler Radar',
            authorId: 'tr-author',
            author: { fullName: 'Dr. Menon' },
            category: { name: 'Radar' },
            trainers: [{ userId: 'tr-primary' }],
          }),
        },
        learningMaterial: {
          findMany: jest.fn().mockResolvedValue([{ id: 'm-1' }, { id: 'm-2' }, { id: 'm-3' }]),
        },
        learningMaterialDownloadEvent: {
          findMany: jest.fn().mockResolvedValue([{ materialId: 'm-1' }]), // 33% < 70%
          findFirst: jest.fn().mockResolvedValue({ material: { uploaderId: 'tr-uploader' } }),
        },
        courseFeedback: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockImplementation(async ({ data }) => ({ id: 'fb-new', ...data })),
        },
      };
      const trainerComp: any = { recalculateFeedbackForTrainer: jest.fn().mockResolvedValue([]) };
      const traineeService = new TraineeService(prisma, {} as any, {} as any, undefined, trainerComp);

      const validPayload = {
        rating: 5,
        metrics: { teachingClarity: 5, subjectExplanation: 5, practicalExplanation: 5, doubtClarification: 5 },
        feedbackSource: 'TRAINER_LIBRARY',
      };

      // Below 70% threshold -> ForbiddenException
      await expect(traineeService.submitCourseFeedback('te-1', 'c-1', validPayload)).rejects.toThrow(
        ForbiddenException,
      );

      // Meets 100% threshold -> succeeds without enrollment, attributes to uploader, triggers recalculation
      prisma.learningMaterialDownloadEvent.findMany.mockResolvedValue([
        { materialId: 'm-1' },
        { materialId: 'm-2' },
        { materialId: 'm-3' },
      ]);
      const saved = await traineeService.submitCourseFeedback('te-1', 'c-1', validPayload);
      expect(saved.trainerId).toBe('tr-uploader');
      expect(saved.feedbackSource).toBe('TRAINER_LIBRARY');
      expect(trainerComp.recalculateFeedbackForTrainer).toHaveBeenCalledWith('tr-uploader');

      // Duplicate submission -> ConflictException (first call inside getLibraryFeedbackStatus, second call duplicate check)
      prisma.courseFeedback.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'fb-new' });
      await expect(traineeService.submitCourseFeedback('te-1', 'c-1', validPayload)).rejects.toThrow(
        ConflictException,
      );
    });

    it('skips unnecessary trainer recalculation on phone-only update and triggers on expertise update', async () => {
      const prisma: any = {
        user: {
          update: jest.fn(),
          findUnique: jest.fn().mockResolvedValue({
            id: 'tr-1',
            fullName: 'Trainer One',
            email: 'tr@imd.gov.in',
            organization: 'IMD',
            trainerProfile: null,
            profile: null,
            qualifications: [],
            skills: [],
            evidences: [],
          }),
        },
        userProfile: { upsert: jest.fn() },
        trainerProfile: { upsert: jest.fn() },
      };
      const trainerComp: any = { safeRecalculateAllForTrainer: jest.fn().mockResolvedValue(undefined) };
      const trainerSvc = new TrainerService(prisma, {} as any, {} as any, {} as any, undefined, trainerComp);

      await trainerSvc.updateProfile('tr-1', { phone: '+91 9876543210' });
      expect(trainerComp.safeRecalculateAllForTrainer).not.toHaveBeenCalled();

      await trainerSvc.updateProfile('tr-1', { subjectExpertise: ['Radar Meteorology'] });
      expect(trainerComp.safeRecalculateAllForTrainer).toHaveBeenCalledWith('tr-1');
    });

    it('returns both independent Part 1 and Part 2 trainer analyses in Admin report', async () => {
      const prisma: any = {
        competency: { findMany: jest.fn().mockResolvedValue([]) },
        trainerProfile: { findMany: jest.fn().mockResolvedValue([]) },
        trainerCompetencyAnalysis: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'tca-1',
              trainerId: 'tr-1',
              trainer: { fullName: 'Dr. Ravi' },
              subject: 'Radar Meteorology',
              category: 'Radar',
              informationScore: 88,
              suitableToTeach: true,
              supportingEvidence: { details: ['Ph.D.'] },
              missingInformation: [],
              calculatedAt: new Date(),
            },
          ]),
        },
        trainerFeedbackAnalysis: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'tfa-1',
              trainerId: 'tr-1',
              trainer: { fullName: 'Dr. Ravi' },
              subject: 'Radar Meteorology',
              feedbackScore: null,
              feedbackCount: 1,
              teachingClarityLevel: 'Strong',
              subjectExplanationLevel: 'Strong',
              practicalExplanationLevel: 'Satisfactory',
              doubtClarificationLevel: 'Strong',
              sentimentBreakdown: { positive: 1, neutral: 0, negative: 0 },
              dataSufficiency: 'INSUFFICIENT_DATA',
              calculatedAt: new Date(),
            },
          ]),
        },
        traineeCompetencyAnalysis: { findMany: jest.fn().mockResolvedValue([]) },
        user: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) },
        trainerTraineeAssignment: { findMany: jest.fn().mockResolvedValue([]) },
        learningActivityAssignment: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const matchingSvc = new MatchingService(prisma, bridge, {} as any, {} as any);
      const report = await matchingSvc.getAdminCompetencyOverview();
      expect(report.trainerInformationAnalyses).toHaveLength(1);
      expect(report.trainerInformationAnalyses[0].informationScore).toBe(88);
      expect(report.trainerFeedbackAnalyses).toHaveLength(1);
      expect(report.trainerFeedbackAnalyses[0].feedbackScore).toBeNull();
      expect(report.trainerFeedbackAnalyses[0].dataSufficiency).toBe('INSUFFICIENT_DATA');
    });
  });

  describe('Role guards on CompetencyController', () => {
    it('enforces ADMIN, TRAINEE, and TRAINER role metadata on endpoints', () => {
      expect(Reflect.getMetadata(ROLES_KEY, CompetencyController.prototype.getAdminOverview)).toEqual([Role.ADMIN]);
      expect(Reflect.getMetadata(ROLES_KEY, CompetencyController.prototype.allocateTrainer)).toEqual([Role.ADMIN]);
      expect(Reflect.getMetadata(ROLES_KEY, CompetencyController.prototype.getTraineeRecommendations)).toEqual([Role.TRAINEE]);
      expect(Reflect.getMetadata(ROLES_KEY, CompetencyController.prototype.getTrainerAssignedTrainees)).toEqual([Role.TRAINER, Role.ADMIN]);
    });
  });

  describe('Canonical compatibility parity & unified mentor booking', () => {
    it('uses identical canonical compatibility score across recommendations and allocation (0-100)', async () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockImplementation(async ({ where }: any) => {
            if (where.id === 'te-canon') {
              return { id: 'te-canon', role: Role.TRAINEE, accountStatus: 'ACTIVE', fullName: 'Trainee One' };
            }
            if (where.id === 'tr-canon') {
              return {
                id: 'tr-canon',
                role: Role.TRAINER,
                accountStatus: 'ACTIVE',
                fullName: 'Dr. Canon',
                trainerProfile: {
                  userId: 'tr-canon',
                  roleTitle: 'Senior Scientist',
                  organization: 'IMD',
                  subjectExpertise: ['Radar Meteorology'],
                },
              };
            }
            return null;
          }),
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'tr-canon',
              fullName: 'Dr. Canon',
              skills: [],
              trainerProfile: {
                roleTitle: 'Senior Scientist',
                organization: 'IMD',
                subjectExpertise: ['Radar Meteorology'],
                operationalTarget: null,
              },
              trainerCompetencyAnalyses: [
                { subject: 'Radar Meteorology', category: 'Radar', informationScore: 90, suitableToTeach: true },
              ],
              trainerFeedbackAnalyses: [
                { subject: 'Radar Meteorology', feedbackScore: 80, dataSufficiency: 'SUFFICIENT' },
              ],
            },
          ]),
        },
        trainerProfile: { upsert: jest.fn().mockResolvedValue({ userId: 'tr-canon' }) },
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'tp-canon' }]),
        traineeCompetencyAnalysis: {
          findMany: jest.fn().mockResolvedValue([
            {
              traineeId: 'te-canon',
              subject: 'Radar Meteorology',
              category: 'Radar',
              competencyScore: 55,
              proficiencyStatus: 'MINOR_GAP',
            },
          ]),
          findUnique: jest.fn().mockResolvedValue({
            traineeId: 'te-canon',
            subject: 'Radar Meteorology',
            category: 'Radar',
            competencyScore: 55,
            proficiencyStatus: 'MINOR_GAP',
          }),
        },
        trainerCompetencyAnalysis: {
          findUnique: jest.fn().mockResolvedValue({
            trainerId: 'tr-canon',
            subject: 'Radar Meteorology',
            category: 'Radar',
            informationScore: 90,
            suitableToTeach: true,
          }),
        },
        trainerFeedbackAnalysis: {
          findUnique: jest.fn().mockResolvedValue({
            trainerId: 'tr-canon',
            subject: 'Radar Meteorology',
            feedbackScore: 80,
            dataSufficiency: 'SUFFICIENT',
          }),
        },
        trainerTraineeAssignment: {
          findMany: jest.fn().mockResolvedValue([]),
          groupBy: jest.fn().mockResolvedValue([]),
          findFirst: jest.fn().mockResolvedValue(null),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          create: jest.fn().mockImplementation(async ({ data }) => ({ id: 'assign-canon', ...data })),
        },
        $transaction: jest.fn(async (cb: any) => cb(prisma)),
      };

      const matching = new MatchingService(
        prisma,
        bridge,
        { safeRecalculateAllForTrainer: jest.fn() } as any,
        { safeRecalculateForTrainee: jest.fn() } as any,
      );

      const recResult = await matching.getRecommendationsForTrainee('te-canon');
      expect(recResult.recommendations).toHaveLength(1);
      const recommendedScore = recResult.recommendations[0].compatibilityScore;
      expect(recommendedScore).toBeGreaterThanOrEqual(0);
      expect(recommendedScore).toBeLessThanOrEqual(100);

      const allocated = await matching.allocateTrainer({
        traineeId: 'te-canon',
        trainerId: 'tr-canon',
        subject: 'Radar Meteorology',
      });
      expect(allocated.compatibilityScore).toBe(recommendedScore);
    });

    it('books mentor session using an active Trainer User.id directly by auto-creating MentorProfile', async () => {
      const prisma: any = {
        mentorProfile: {
          findFirst: jest.fn().mockResolvedValue(null),
          upsert: jest.fn().mockResolvedValue({
            id: 'mp-auto-1',
            userId: 'tr-user-99',
            isAvailable: true,
            user: { id: 'tr-user-99', fullName: 'Dr. Auto Mentor', role: Role.TRAINER, accountStatus: 'ACTIVE' },
          }),
        },
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'tr-user-99',
            fullName: 'Dr. Auto Mentor',
            role: Role.TRAINER,
            accountStatus: 'ACTIVE',
            organization: 'IMD Pune',
            trainerProfile: {
              roleTitle: 'Lead Meteorologist',
              specialization: 'Doppler Radar',
              organization: 'IMD Pune',
              subjectExpertise: ['Doppler Radar'],
            },
          }),
        },
        mentorRequest: {
          create: jest.fn().mockImplementation(async ({ data }) => ({
            id: 'mr-1',
            ...data,
            createdAt: new Date('2026-12-08T10:00:00Z'),
            mentor: { user: { id: 'tr-user-99', fullName: 'Dr. Auto Mentor' } },
          })),
        },
      };

      const traineeSvc = new TraineeService(prisma, {} as any, {} as any);
      const booked = await traineeSvc.requestMentorSession('te-1', {
        mentorId: 'tr-user-99',
        topic: 'Doppler Radar Doubt Clearing',
      });

      expect(booked.mentorName).toBe('Dr. Auto Mentor');
      expect(booked.status).toBe('Pending');
      expect(prisma.mentorProfile.upsert).toHaveBeenCalled();
    });

    it('recalculates stale trainee competency when source data is newer and skips when fresh', async () => {
      const calcAtOld = new Date('2026-12-01T00:00:00Z');
      const calcAtFresh = new Date('2026-12-09T00:00:00Z');
      const sourceUpdated = new Date('2026-12-08T00:00:00Z');

      const prisma: any = {
        traineeCompetencyAnalysis: {
          findFirst: jest.fn().mockResolvedValue({ calculatedAt: calcAtOld }),
        },
        user: { findUnique: jest.fn().mockResolvedValue({ updatedAt: calcAtOld }) },
        traineeProfile: { findUnique: jest.fn().mockResolvedValue({ updatedAt: sourceUpdated }) },
        assessmentAttempt: { findFirst: jest.fn().mockResolvedValue(null) },
        courseEnrollment: { findFirst: jest.fn().mockResolvedValue(null) },
        lessonProgress: { findFirst: jest.fn().mockResolvedValue(null) },
        studyActivity: { findFirst: jest.fn().mockResolvedValue(null) },
        learningActivityAssignment: { findFirst: jest.fn().mockResolvedValue(null) },
      };

      const svc = new TraineeCompetencyService(prisma, bridge);
      const spy = jest.spyOn(svc, 'safeRecalculateForTrainee').mockResolvedValue();

      await svc.ensureFreshForTrainee('te-stale');
      expect(spy).toHaveBeenCalledTimes(1);

      spy.mockClear();
      prisma.traineeCompetencyAnalysis.findFirst.mockResolvedValue({ calculatedAt: calcAtFresh });
      await svc.ensureFreshForTrainee('te-stale');
      expect(spy).not.toHaveBeenCalled();
    });

    it('acquires advisory lock & rejects concurrent reassignment when conditional update count is 0', async () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'tr-new',
            role: Role.TRAINER,
            accountStatus: 'ACTIVE',
            trainerProfile: { userId: 'tr-new', subjectExpertise: ['Radar Meteorology'] },
          }),
        },
        trainerProfile: { upsert: jest.fn().mockResolvedValue({ userId: 'tr-new' }) },
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'lock' }]),
        trainerTraineeAssignment: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'assign-race',
            trainerId: 'tr-old',
            traineeId: 'te-1',
            subject: 'Radar Meteorology',
            category: 'Radar',
            status: AssignmentStatus.ACTIVE,
          }),
          findMany: jest.fn().mockResolvedValue([]),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          create: jest.fn(),
        },
        trainerCompetencyAnalysis: {
          findUnique: jest.fn().mockResolvedValue({ informationScore: 90, suitableToTeach: true, category: 'Radar' }),
        },
        trainerFeedbackAnalysis: {
          findUnique: jest.fn().mockResolvedValue({ feedbackScore: 80, dataSufficiency: 'SUFFICIENT' }),
        },
        traineeCompetencyAnalysis: {
          findUnique: jest.fn().mockResolvedValue({ competencyScore: 55, category: 'Radar' }),
        },
        $transaction: jest.fn(async (cb: any) => cb(prisma)),
      };

      const matching = new MatchingService(
        prisma,
        bridge,
        { safeRecalculateAllForTrainer: jest.fn() } as any,
        { safeRecalculateForTrainee: jest.fn() } as any,
      );

      await expect(matching.reassignTrainee('assign-race', 'tr-new')).rejects.toThrow(ConflictException);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2); // advisory lock + trainer profile lock
      expect(prisma.trainerTraineeAssignment.create).not.toHaveBeenCalled();
    });

    it('throws BadRequestException instead of clamping invalid compatibility scores outside 0-100', async () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockImplementation(async ({ where }: any) => {
            if (where.id === 'te-1') return { id: 'te-1', role: Role.TRAINEE, accountStatus: 'ACTIVE' };
            if (where.id === 'tr-1') {
              return { id: 'tr-1', role: Role.TRAINER, accountStatus: 'ACTIVE', trainerProfile: { userId: 'tr-1', subjectExpertise: ['Radar'] } };
            }
            return null;
          }),
        },
        trainerProfile: { upsert: jest.fn().mockResolvedValue({ userId: 'tr-1' }) },
        $queryRaw: jest.fn().mockResolvedValue([]),
        trainerTraineeAssignment: {
          findFirst: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue([]),
        },
        trainerCompetencyAnalysis: {
          findUnique: jest.fn().mockResolvedValue({ informationScore: 90, suitableToTeach: true, category: 'Radar' }),
        },
        trainerFeedbackAnalysis: { findUnique: jest.fn().mockResolvedValue(null) },
        traineeCompetencyAnalysis: { findUnique: jest.fn().mockResolvedValue({ competencyScore: 50, category: 'Radar' }) },
        $transaction: jest.fn(async (cb: any) => cb(prisma)),
      };
      const fakeBridge: any = {
        runTask: jest.fn().mockResolvedValue({ compatibilityScore: 145 }),
      };

      const matching = new MatchingService(
        prisma,
        fakeBridge,
        { safeRecalculateAllForTrainer: jest.fn() } as any,
        { safeRecalculateForTrainee: jest.fn() } as any,
      );

      await expect(
        matching.allocateTrainer({ traineeId: 'te-1', trainerId: 'tr-1', subject: 'Radar' }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
