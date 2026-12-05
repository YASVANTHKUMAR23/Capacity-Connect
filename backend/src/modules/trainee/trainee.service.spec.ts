import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  AssessmentStatus,
  CourseStatus,
  MaterialCollection,
  QuestionType,
  Role,
} from '@prisma/client';
import { TraineeService } from './trainee.service';

describe('TraineeService', () => {
  const createRedisMock = () => ({
    getJson: jest.fn().mockResolvedValue(null),
    setJson: jest.fn().mockResolvedValue(undefined),
    getOrSetWithGen: jest.fn((_g: string, _b: any, _t: number, fn: () => Promise<any>) => fn()),
    invalidateGen: jest.fn().mockResolvedValue(undefined),
    incrGeneration: jest.fn().mockResolvedValue(undefined),
    getGen: jest.fn().mockResolvedValue(1),
  });

  const createStorageMock = () => ({
    sanitizeFilename: jest.fn((name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_')),
    uploadBuffer: jest.fn().mockResolvedValue({ key: 'evidence/u1/cert.pdf', size: 100 }),
    deleteObject: jest.fn().mockResolvedValue(undefined),
    getSignedDownloadUrl: jest.fn().mockResolvedValue('https://example.com/signed'),
    getObjectStream: jest.fn().mockResolvedValue(null),
  });

  describe('onboarding diagnostic', () => {
    it('returns exactly ten four-option questions without answer-key fields', async () => {
      const questions = Array.from({ length: 10 }, (_, questionIndex) => ({
        id: `question-${questionIndex}`,
        prompt: `Question ${questionIndex + 1}`,
        topic: 'IMD & Observations',
        sequenceNumber: questionIndex + 1,
        options: Array.from({ length: 4 }, (_, optionIndex) => ({
          id: `question-${questionIndex}-option-${optionIndex}`,
          indexNum: optionIndex,
          text: `Option ${optionIndex + 1}`,
          isCorrect: optionIndex === 1,
        })),
        correctAnswerText: 'secret answer',
      }));
      const prisma = {
        assessment: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'diagnostic-id',
            title: 'IMD Diagnostic',
            timeLimitMinutes: 20,
            questions,
          }),
        },
        assessmentAttempt: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      const result = await service.getOnboardingPreassessment('trainee-user-id');

      expect(result.questions).toHaveLength(10);
      for (const question of result.questions) {
        expect(question.options).toHaveLength(4);
        expect(question.options.every((option) => 'id' in option && 'text' in option)).toBe(true);
        expect(question).not.toHaveProperty('correctAnswerText');
        expect(question.options[0]).not.toHaveProperty('isCorrect');
      }
    });

    it('creates diagnostic attempt with server startedAt/expiresAt, handles P2002 race, and calculates server duration ignoring client time', async () => {
      const questions = Array.from({ length: 10 }, (_, i) => ({
        id: `dq-${i}`,
        prompt: `Q${i}`,
        topic: 'IMD & Observations',
        points: 10,
        sequenceNumber: i + 1,
        options: Array.from({ length: 4 }, (__, oi) => ({
          id: `dq-${i}-opt-${oi}`,
          indexNum: oi,
          text: `Opt ${oi}`,
          isCorrect: oi === 0,
        })),
      }));

      const startedAt = new Date(Date.now() - 120_000);
      const expiresAt = new Date(startedAt.getTime() + 20 * 60_000);
      const existingAttempt = {
        id: 'diag-att-1',
        assessmentId: 'diagnostic-id',
        userId: 'u1',
        attemptNumber: 1,
        status: 'IN_PROGRESS',
        gradingStatus: 'IN_PROGRESS',
        startedAt,
        expiresAt,
        submittedAt: startedAt,
        answers: questions.map((q) => ({
          id: `da-${q.id}`,
          questionId: q.id,
          selectedId: `${q.id}-opt-0`,
          isCorrect: false,
        })),
      };

      const tx = {
        assessmentAttempt: {
          findFirst: jest.fn().mockResolvedValue(existingAttempt),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        assessmentQuestion: { findMany: jest.fn().mockResolvedValue(questions) },
        assessmentAnswer: { update: jest.fn().mockResolvedValue({}) },
        competency: { upsert: jest.fn().mockResolvedValue({ id: 'comp-1', name: 'IMD & Observations' }) },
        userCompetencyScore: { upsert: jest.fn().mockResolvedValue({}) },
        traineeProfile: { upsert: jest.fn().mockResolvedValue({ onboardingStep: 4 }) },
      };

      const prisma = {
        assessment: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'diagnostic-id',
            title: 'IMD Diagnostic',
            timeLimitMinutes: 20,
            questions,
          }),
        },
        assessmentAttempt: {
          findFirst: jest
            .fn()
            .mockResolvedValueOnce(null) // startOnboardingPreassessment initial check
            .mockResolvedValueOnce(existingAttempt) // race fallback after P2002
            .mockResolvedValueOnce(existingAttempt), // submitOnboardingPreassessment pre-check
          create: jest.fn().mockRejectedValue({ code: 'P2002' }),
        },
        traineeProfile: { upsert: jest.fn().mockResolvedValue({ onboardingStep: 3, onboardingCompleted: false }) },
        userCompetencyScore: { findMany: jest.fn().mockResolvedValue([]) },
        $transaction: jest.fn((cb: any) => cb(tx)),
      };

      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      const started = await service.startOnboardingPreassessment('u1');
      expect(started.submitted).toBe(false);
      expect(started.startedAt).toBe(startedAt.toISOString());
      expect(started.expiresAt).toBe(expiresAt.toISOString());

      // Pass bogus spoofed client duration (99999); server computes ~120s from startedAt
      const res = await service.submitOnboardingPreassessment('u1', 99999);
      expect(res?.score).toBe(100);
      expect(tx.assessmentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'SUBMITTED',
            gradingStatus: 'GRADED',
            timeTakenSec: expect.any(Number),
          }),
        }),
      );
      const passedTime =
        tx.assessmentAttempt.updateMany.mock.calls[0][0].data.timeTakenSec;
      expect(passedTime).toBeGreaterThanOrEqual(115);
      expect(passedTime).toBeLessThan(200);
    });
  });

  describe('course progress consistency, enrollment concurrency, and lesson discussions', () => {
    it('rejects enrollment in non-ACTIVE courses and handles P2002 enrollment races safely', async () => {
      const txNonActive = {
        course: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', status: CourseStatus.DRAFT }) },
      };
      const prismaDraft = {
        $transaction: jest.fn((cb: any) => cb(txNonActive)),
      };
      const draftService = new TraineeService(
        prismaDraft as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );
      await expect(draftService.enrollCourse('u1', 'c1')).rejects.toThrow(ForbiddenException);

      const racedEnrollment = {
        id: 'enr-race',
        courseId: 'c1',
        userId: 'u1',
        status: 'ENROLLED',
        completionPercentage: 0,
      };
      const txRace = {
        course: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', status: CourseStatus.ACTIVE }) },
        courseEnrollment: {
          findUnique: jest
            .fn()
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(racedEnrollment),
          create: jest.fn().mockRejectedValue({ code: 'P2002' }),
        },
      };
      const prismaRace = {
        $transaction: jest.fn((cb: any) => cb(txRace)),
      };
      const raceService = new TraineeService(
        prismaRace as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      const res = await raceService.enrollCourse('u1', 'c1');
      expect(res).toEqual(racedEnrollment);
    });

    it('keeps progress identical across getCourses and getCourseDetails even when stored completionPercentage drifts', async () => {
      const modules = [
        {
          id: 'm1',
          sequenceNumber: 1,
          title: 'Module 1',
          description: '',
          lessons: [
            { id: 'l1', title: 'L1', contentType: 'VIDEO', durationMinutes: 10, sequenceNumber: 1, progress: [{ isCompleted: true, positionSec: 0 }] },
            { id: 'l2', title: 'L2', contentType: 'TEXT', durationMinutes: 10, sequenceNumber: 2, progress: [{ isCompleted: false, positionSec: 0 }] },
          ],
        },
      ];
      const courseRow = {
        id: 'c1',
        code: 'C101',
        title: 'Synoptic Met',
        description: null,
        institution: null,
        imageUrl: null,
        level: 'Beginner',
        duration: null,
        deadline: null,
        status: CourseStatus.ACTIVE,
        category: { name: 'Meteorology' },
        author: { fullName: 'Dr. Rao' },
        modules,
        enrollments: [{ id: 'enr1', status: 'IN_PROGRESS', completionPercentage: 99 }], // Stale DB percentage
        assessments: [],
        materials: [],
        reviews: [],
      };
      const prisma = {
        assessment: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
        course: {
          findMany: jest.fn().mockResolvedValue([courseRow]),
          findUnique: jest.fn().mockResolvedValue(courseRow),
        },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      const catalogList = await service.getCourses('u1');
      const details = await service.getCourseDetails('u1', 'c1');

      expect(catalogList[0].progress).toBe(50);
      expect(details.progress).toBe(50);
    });

    it('blocks editing or deleting another user discussion post and allows owner edit', async () => {
      const prisma = {
        lessonDiscussion: {
          findUnique: jest
            .fn()
            .mockResolvedValueOnce({ id: 'comment-1', userId: 'other-user' })
            .mockResolvedValueOnce({ id: 'comment-2', userId: 'u1' }),
          update: jest.fn().mockResolvedValue({
            id: 'comment-2',
            userId: 'u1',
            content: 'Updated insight',
            createdAt: new Date('2026-12-01T10:00:00Z'),
            updatedAt: new Date('2026-12-01T10:05:00Z'),
            user: { id: 'u1', fullName: 'Asha', role: 'TRAINEE' },
          }),
          delete: jest.fn(),
        },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      await expect(service.deleteLessonDiscussion('u1', 'comment-1')).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.lessonDiscussion.delete).not.toHaveBeenCalled();

      const updated = await service.updateLessonDiscussion('u1', 'comment-2', 'Updated insight');
      expect(updated.text).toBe('Updated insight');
      expect(updated.edited).toBe(true);
    });
  });

  describe('assessment autosave concurrency, deadline enforcement, snapshots, and idempotency', () => {
    it('returns existing active attempt on P2002 attempt-creation race without leaking answers', async () => {
      const startedAt = new Date(Date.now() - 10_000);
      const expiresAt = new Date(Date.now() + 500_000);
      const snapshot = {
        title: 'Radar Quiz',
        courseTitle: 'Doppler',
        passMarks: 5,
        totalMarks: 5,
        timeLimitMinutes: 30,
        deadline: null,
        showAnswersAfterDeadline: false,
        questions: [
          {
            id: 'q1',
            sequenceNumber: 1,
            prompt: 'Q1',
            type: QuestionType.MCQ,
            points: 5,
            options: [{ id: 'o1', text: 'Yes', indexNum: 0, isCorrect: true }],
          },
        ],
      };
      const activeRow = {
        id: 'att-concurrent',
        assessmentId: 'a1',
        userId: 'u1',
        status: 'IN_PROGRESS',
        startedAt,
        expiresAt,
        questionSnapshot: snapshot,
        answers: [],
      };
      const prisma = {
        assessment: {
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          findUnique: jest.fn().mockResolvedValue({
            id: 'a1',
            code: null,
            status: AssessmentStatus.LIVE,
            courseId: 'c1',
            course: { id: 'c1', title: 'Doppler' },
            module: null,
            timeLimitMinutes: 30,
            totalMarks: 5,
            passMarks: 5,
            maxAttempts: 2,
            deadline: null,
            detectTabSwitching: false,
            questions: snapshot.questions,
            attempts: [],
          }),
        },
        courseEnrollment: { findUnique: jest.fn().mockResolvedValue({ id: 'enr1', status: 'ENROLLED' }) },
        assessmentAttempt: {
          create: jest.fn().mockRejectedValue({ code: 'P2002' }),
          findFirst: jest.fn().mockResolvedValue(activeRow),
        },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      const paper = await service.getAssessmentForAttempt('u1', Role.TRAINEE, 'a1');
      expect(paper.attemptId).toBe('att-concurrent');
      expect(paper.questions[0].options[0]).not.toHaveProperty('isCorrect');
    });

    it('rejects out-of-order stale autosave sequence and performs partial upsert without deleting existing answers', async () => {
      const attempt = {
        id: 'att-autosave',
        assessmentId: 'a1',
        userId: 'u1',
        status: 'IN_PROGRESS',
        expiresAt: new Date(Date.now() + 600_000),
        questionSnapshot: {
          questions: [
            { id: 'q1', type: QuestionType.MCQ, options: [{ id: 'o1' }, { id: 'o2' }] },
            { id: 'q2', type: QuestionType.SHORT_ANSWER, options: [] },
          ],
        },
        assessment: { courseId: null, deadline: null, questions: [] },
      };
      const deleteMany = jest.fn();
      const tx = {
        assessmentAttempt: { findFirst: jest.fn().mockResolvedValue(attempt) },
        assessmentAnswer: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({}),
          update: jest.fn().mockResolvedValue({}),
          deleteMany,
        },
      };
      const prisma = {
        assessmentAttempt: { findFirst: jest.fn().mockResolvedValue(attempt) },
        $transaction: jest.fn((cb: any) => cb(tx)),
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      // Newer sequence 2 arrives first (partial update for q1 only)
      const resNew = await service.saveAssessmentAnswers('u1', Role.TRAINEE, 'a1', {
        attemptId: 'att-autosave',
        sequence: 2,
        answers: [{ questionId: 'q1', selectedOptionId: 'o1' }],
      });
      expect(resNew.saved).toBe(true);
      expect(deleteMany).not.toHaveBeenCalled();

      // Delayed sequence 1 arrives later -> must NOT overwrite
      const resOld = await service.saveAssessmentAnswers('u1', Role.TRAINEE, 'a1', {
        attemptId: 'att-autosave',
        sequence: 1,
        answers: [{ questionId: 'q1', selectedOptionId: 'o2' }],
      });
      expect(resOld.saved).toBe(false);
      expect(resOld.stale).toBe(true);
      expect(tx.assessmentAnswer.create).toHaveBeenCalledTimes(1);
    });

    it('enforces exact server expiration with zero grace period and persists EXPIRED status', async () => {
      const expiredAttempt = {
        id: 'att-exp',
        assessmentId: 'a1',
        userId: 'u1',
        status: 'IN_PROGRESS',
        expiresAt: new Date(Date.now() - 1_000), // Just 1 second past expiry!
        assessment: { deadline: null },
      };
      const updateMany = jest.fn().mockResolvedValue({ count: 1 });
      const prisma = {
        assessment: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
        assessmentAttempt: {
          findFirst: jest.fn().mockResolvedValue(expiredAttempt),
          updateMany,
        },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      await expect(
        service.saveAssessmentAnswers('u1', Role.TRAINEE, 'a1', {
          attemptId: 'att-exp',
          answers: [],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'EXPIRED' } }),
      );

      await expect(
        service.submitAssessment('u1', Role.TRAINEE, 'a1', {
          attemptId: 'att-exp',
          answers: [],
          timeTakenSec: 10,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('grades authoritative persisted DB answers against historical snapshot and handles concurrent idempotent submission', async () => {
      const startedAt = new Date(Date.now() - 90_000);
      const snapshot = {
        title: 'Old Title',
        courseTitle: 'Old Course',
        passMarks: 10, //Snapshot threshold 10
        totalMarks: 20,
        timeLimitMinutes: 30,
        deadline: null,
        showAnswersAfterDeadline: false,
        questions: [
          {
            id: 'q-ms',
            type: QuestionType.MULTI_SELECT,
            points: 10,
            options: [
              { id: 'ms-1', text: 'CO2', isCorrect: true },
              { id: 'ms-2', text: 'CH4', isCorrect: true },
              { id: 'ms-3', text: 'O2', isCorrect: false },
            ],
          },
          {
            id: 'q-desc',
            type: QuestionType.DESCRIPTIVE,
            points: 10,
            options: [],
          },
        ],
      };

      const persistedAnswers = [
        { id: 'ans-1', questionId: 'q-ms', selectedId: 'ms-1', selectedIds: ['ms-1', 'ms-2'], textAnswer: null },
        { id: 'ans-2', questionId: 'q-desc', selectedId: null, selectedIds: [], textAnswer: 'Cyclone lifecycle analysis' },
      ];

      // Live assessment later mutated by trainer (passMarks changed to 20, questions removed)
      const mutatedLiveAssessment = {
        id: 'a1',
        code: null,
        courseId: 'c1',
        status: AssessmentStatus.LIVE,
        maxAttempts: 2,
        passMarks: 20,
        totalMarks: 50,
        deadline: null,
        questions: [],
      };

      const tx = {
        assessment: { findUnique: jest.fn().mockResolvedValue(mutatedLiveAssessment) },
        courseEnrollment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1', status: 'ENROLLED' }) },
        assessmentAttempt: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'att-1',
              assessmentId: 'a1',
              userId: 'u1',
              attemptNumber: 1,
              status: 'IN_PROGRESS',
              startedAt,
              expiresAt: new Date(Date.now() + 600_000),
              submittedAt: startedAt,
              questionSnapshot: snapshot,
              tabSwitchCount: 0,
            },
          ]),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        assessmentAnswer: {
          findMany: jest.fn().mockResolvedValue(persistedAnswers),
          update: jest.fn().mockResolvedValue({}),
        },
      };

      const prisma = {
        assessment: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
        assessmentAttempt: { findFirst: jest.fn().mockResolvedValue(null) },
        $transaction: jest.fn((cb: any) => cb(tx)),
      };

      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      // Submit WITHOUT resending answers in payload -> must grade persisted DB answers using snapshot
      const submitted = await service.submitAssessment('u1', Role.TRAINEE, 'a1', {
        attemptId: 'att-1',
        answers: [],
      });

      expect(submitted.score).toBe(10);
      expect(submitted.maxScore).toBe(20);
      expect(submitted.gradingStatus).toBe('PARTIALLY_GRADED');
      expect(submitted.passed).toBeNull(); // Pending manual review cannot show Pass/Fail yet
    });

    it('uses historical snapshot passMarks & prevents reading another trainee attemptId in getAssessmentResult', async () => {
      const snapshot = {
        title: 'Snapshot Quiz',
        courseTitle: 'Snapshot Course',
        passMarks: 5,
        totalMarks: 10,
        timeLimitMinutes: 20,
        deadline: null,
        showAnswersAfterDeadline: true,
        questions: [
          {
            id: 'q1',
            prompt: 'Original prompt text',
            type: 'MCQ',
            points: 10,
            topic: 'Radar',
            explanation: 'Original explanation',
            options: [{ id: 'opt1', text: 'Original Option', isCorrect: true }],
          },
        ],
      };

      const prisma = {
        assessment: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'a1',
            title: 'Edited Title',
            course: { title: 'Edited Course' },
            passMarks: 99,
            totalMarks: 100,
            timeLimitMinutes: 90,
            deadline: null,
            questions: [],
            attempts: [
              {
                id: 'att-mine',
                userId: 'u1',
                status: 'SUBMITTED',
                attemptNumber: 1,
                score: 10,
                maxScore: 10,
                percentage: 100,
                passed: true,
                gradingStatus: 'GRADED',
                timeTakenSec: null,
                submittedAt: new Date('2026-12-01T10:00:00Z'),
                questionSnapshot: snapshot,
                answers: [{ questionId: 'q1', selectedId: 'opt1', selectedIds: ['opt1'], isCorrect: true, marksAwarded: 10 }],
              },
              {
                id: 'att-other-trainee',
                userId: 'u2',
                status: 'SUBMITTED',
                attemptNumber: 1,
                score: 0,
                maxScore: 10,
                percentage: 0,
                passed: false,
                gradingStatus: 'GRADED',
                timeTakenSec: 50,
                submittedAt: new Date('2026-12-01T11:00:00Z'),
                questionSnapshot: snapshot,
                answers: [],
              },
            ],
          }),
        },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      // Trying to view another user's attemptId must fail with NotFoundException
      await expect(
        service.getAssessmentResult('u1', 'a1', 'att-other-trainee'),
      ).rejects.toThrow(NotFoundException);

      const res = await service.getAssessmentResult('u1', 'a1', 'att-mine');
      expect(res.title).toBe('Snapshot Quiz');
      expect(res.courseTitle).toBe('Snapshot Course');
      expect(res.passMarks).toBe(5);
      expect(res.timeTakenLabel).toBe('Not recorded');
      expect(res.classAvgScore).toBe(50); // Average of u1 (100%) and u2 (0%)
    });
  });

  describe('database-level library pagination, evidence, notifications, and profile validation', () => {
    it('executes database-level skip, take, count, and filter clauses in getLibraryPaginated', async () => {
      const countMock = jest.fn().mockResolvedValue(25);
      const findManyMaterials = jest.fn().mockResolvedValue([
        {
          id: 'mat-1',
          courseId: 'c1',
          collection: MaterialCollection.COURSE_BOOK,
          title: 'Cyclone Handbook',
          description: 'Track chart',
          chapterTitle: 'Ch 1',
          topicTitle: 'Dvorak',
          moduleId: null,
          lessonId: null,
          category: 'Documents',
          fileFormat: 'PDF',
          fileName: 'cyclone.pdf',
          mimeType: 'application/pdf',
          fileSize: '2.1 MB',
          version: 'v1.0',
          tags: [],
          viewsCount: 4,
          downloads: 1,
          createdAt: new Date('2026-12-01T00:00:00Z'),
          course: { id: 'c1', title: 'Cyclone Course', code: 'CYC101' },
          module: null,
        },
      ]);
      const prisma = {
        learningMaterial: { count: countMock, findMany: findManyMaterials },
        course: { findMany: jest.fn().mockResolvedValue([{ id: 'c1', title: 'Cyclone Course', code: 'CYC101' }]) },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      const page2 = await service.getLibraryPaginated('u1', {
        page: 2,
        limit: 10,
        search: 'Cyclone',
        collection: 'COURSE_BOOK',
        courseId: 'c1',
        category: 'Documents',
      });

      expect(countMock).toHaveBeenCalledTimes(1);
      expect(findManyMaterials).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        }),
      );
      expect(page2.total).toBe(25);
      expect(page2.totalPages).toBe(3);
      expect(page2.page).toBe(2);
      expect(page2.items).toHaveLength(1);
    });

    it('rejects unexpected profile fields, preserves skill IDs, and deletes only removed skills', async () => {
      const tx = {
        userSkill: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'sk-keep', name: 'Doppler Radar' },
            { id: 'sk-drop', name: 'Legacy Tool' },
          ]),
          deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          create: jest.fn().mockResolvedValue({ id: 'sk-new', name: 'NWP' }),
          update: jest.fn(),
        },
      };
      const prisma = {
        $transaction: jest.fn((cb: any) => cb(tx)),
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'u1',
            fullName: 'Asha',
            email: 'asha@imd.gov.in',
            role: Role.TRAINEE,
            createdAt: new Date(),
            profile: null,
            traineeProfile: null,
            qualifications: [],
            workExperiences: [],
            skills: [],
            evidences: [],
          }),
        },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      // Mass-assignment / unexpected field must be rejected
      await expect(service.updateProfile('u1', { role: 'ADMIN' })).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        service.updateProfile('u1', {
          qualifications: [{ degree: 'B.Sc', institution: 'DU', year: '1800' }],
        }),
      ).rejects.toThrow(BadRequestException);

      await service.updateProfile('u1', { skills: ['Doppler Radar', 'NWP', 'nwp'] });
      expect(tx.userSkill.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['sk-drop'] }, userId: 'u1' },
      });
      expect(tx.userSkill.create).toHaveBeenCalledTimes(1);
      expect(tx.userSkill.create).toHaveBeenCalledWith({
        data: { userId: 'u1', name: 'NWP' },
      });
    });

    it('rejects missing storage files cleanly for certificates and tracks AnnouncementRead atomically', async () => {
      const storage = createStorageMock();
      storage.getSignedDownloadUrl.mockResolvedValue(null);
      const prisma = {
        certificate: {
          findFirst: jest.fn().mockResolvedValue({ id: 'cert-1', userId: 'u1', fileUrl: 'certs/c1.pdf' }),
        },
        notificationRecipient: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
        announcement: { findMany: jest.fn().mockResolvedValue([{ id: 'a1' }]) },
        announcementRead: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
        $transaction: jest.fn((cb: any) => cb(prisma)),
      };
      const service = new TraineeService(
        prisma as any,
        storage as any,
        createRedisMock() as any,
      );

      await expect(service.getCertificateDownload('u1', 'cert-1')).rejects.toThrow(
        NotFoundException,
      );

      const marked = await service.markAllNotificationsRead('u1');
      expect(marked).toEqual({ updated: 3 });
    });
  });
});
