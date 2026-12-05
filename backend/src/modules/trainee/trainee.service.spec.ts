import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AssessmentStatus, CourseStatus, QuestionType, Role } from '@prisma/client';
import { TraineeService } from './trainee.service';

describe('TraineeService', () => {
  const createRedisMock = () => ({
    getJson: jest.fn().mockResolvedValue(null),
    setJson: jest.fn().mockResolvedValue(undefined),
    invalidateGen: jest.fn().mockResolvedValue(undefined),
    incrGeneration: jest.fn().mockResolvedValue(undefined),
    getGen: jest.fn().mockResolvedValue(1),
  });

  const createStorageMock = () => ({
    sanitizeFilename: jest.fn((name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_')),
    uploadBuffer: jest.fn().mockResolvedValue({ key: 'evidence/u1/cert.pdf', size: 100 }),
    deleteObject: jest.fn().mockResolvedValue(undefined),
    getDownloadUrl: jest.fn().mockResolvedValue('https://example.com/signed'),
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
  });

  describe('course enrollment and course access', () => {
    it('rejects enrollment in non-ACTIVE courses', async () => {
      const prisma = {
        course: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', status: CourseStatus.DRAFT }) },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      await expect(service.enrollCourse('u1', 'c1')).rejects.toThrow(ForbiddenException);
    });

    it('treats duplicate enrollment in ACTIVE course idempotently', async () => {
      const existingEnrollment = {
        id: 'enr-1',
        courseId: 'c1',
        userId: 'u1',
        status: 'ENROLLED',
        completionPercentage: 40,
      };
      const prisma = {
        course: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', status: CourseStatus.ACTIVE }) },
        courseEnrollment: {
          findUnique: jest.fn().mockResolvedValue(existingEnrollment),
          create: jest.fn(),
        },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      const res = await service.enrollCourse('u1', 'c1');
      expect(res).toEqual(existingEnrollment);
      expect(prisma.courseEnrollment.create).not.toHaveBeenCalled();
    });
  });

  describe('lesson notes and discussions', () => {
    it('blocks lesson notes for unenrolled trainees', async () => {
      const prisma = {
        courseLesson: {
          findUnique: jest.fn().mockResolvedValue({ id: 'l1', module: { courseId: 'c1' } }),
        },
        courseEnrollment: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      await expect(service.upsertLessonNote('u1', 'l1', 'My notes')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('blocks deleting another user discussion post', async () => {
      const prisma = {
        lessonDiscussion: {
          findUnique: jest.fn().mockResolvedValue({ id: 'comment-1', userId: 'other-user' }),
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
    });
  });

  describe('assessment timer, autosave, grading, and snapshots', () => {
    it('creates server-timed IN_PROGRESS attempt and hides answer keys', async () => {
      const prisma = {
        assessment: {
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          findUnique: jest.fn().mockResolvedValue({
            id: 'a1',
            code: 'QUIZ-1',
            title: 'Synoptic Quiz',
            instructions: 'Read carefully',
            type: 'QUIZ',
            status: AssessmentStatus.LIVE,
            courseId: 'c1',
            course: { id: 'c1', title: 'Synoptic Meteorology' },
            module: { id: 'm1', title: 'Module 1' },
            timeLimitMinutes: 30,
            totalMarks: 10,
            passMarks: 5,
            maxAttempts: 2,
            deadline: null,
            scheduledAt: null,
            shuffleQuestions: false,
            detectTabSwitching: true,
            questions: [
              {
                id: 'q1',
                sequenceNumber: 1,
                prompt: 'Which instrument measures pressure?',
                type: QuestionType.MCQ,
                points: 5,
                topic: 'Instruments',
                correctAnswerText: null,
                options: [
                  { id: 'o1', indexNum: 0, text: 'Barometer', isCorrect: true },
                  { id: 'o2', indexNum: 1, text: 'Anemometer', isCorrect: false },
                ],
              },
            ],
            attempts: [],
          }),
        },
        courseEnrollment: {
          findUnique: jest.fn().mockResolvedValue({ id: 'enr1', status: 'ENROLLED' }),
        },
        assessmentAttempt: {
          create: jest.fn().mockImplementation(async ({ data }) => ({
            id: 'att-1',
            ...data,
            answers: [],
          })),
        },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      const paper = await service.getAssessmentForAttempt('u1', Role.TRAINEE, 'a1');

      expect(paper.attemptId).toBe('att-1');
      expect(paper.expiresAt).toBeTruthy();
      expect(paper.remainingSeconds).toBeGreaterThan(0);
      expect(paper.questions[0].options[0]).not.toHaveProperty('isCorrect');
    });

    it('rejects assessment submission when trainee enrollment is DROPPED', async () => {
      const tx = {
        assessment: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'a1',
            code: 'QUIZ-1',
            courseId: 'c1',
            status: AssessmentStatus.LIVE,
            questions: [],
          }),
        },
        courseEnrollment: {
          findUnique: jest.fn().mockResolvedValue({ id: 'enr1', status: 'DROPPED' }),
        },
      };
      const prisma = {
        assessment: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
        $transaction: jest.fn((cb: any) => cb(tx)),
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      await expect(
        service.submitAssessment('u1', Role.TRAINEE, 'a1', {
          answers: [],
          timeTakenSec: 60,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('grades MULTI_SELECT by exact option set equality and SHORT_ANSWER without loose substring false positives', async () => {
      const startedAt = new Date(Date.now() - 45_000);
      const tx = {
        assessment: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'a1',
            code: 'QUIZ-1',
            courseId: 'c1',
            status: AssessmentStatus.LIVE,
            maxAttempts: 2,
            passMarks: 10,
            totalMarks: 10,
            deadline: null,
            questions: [
              {
                id: 'q-ms',
                sequenceNumber: 1,
                prompt: 'Select greenhouse gases',
                type: QuestionType.MULTI_SELECT,
                points: 5,
                topic: 'Atmosphere',
                correctAnswerText: null,
                explanation: '',
                options: [
                  { id: 'ms-1', text: 'CO2', indexNum: 0, isCorrect: true },
                  { id: 'ms-2', text: 'CH4', indexNum: 1, isCorrect: true },
                  { id: 'ms-3', text: 'Argon', indexNum: 2, isCorrect: false },
                ],
              },
              {
                id: 'q-sa',
                sequenceNumber: 2,
                prompt: 'Standard sea-level pressure unit in meteorology?',
                type: QuestionType.SHORT_ANSWER,
                points: 5,
                topic: 'Pressure',
                correctAnswerText: 'hPa | hectopascal',
                explanation: '',
                options: [],
              },
            ],
          }),
        },
        courseEnrollment: {
          findUnique: jest.fn().mockResolvedValue({ id: 'enr1', status: 'ENROLLED' }),
        },
        assessmentAttempt: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'att-1',
              status: 'IN_PROGRESS',
              startedAt,
              expiresAt: new Date(Date.now() + 600_000),
              submittedAt: startedAt,
              attemptNumber: 1,
              tabSwitchCount: 0,
            },
          ]),
          update: jest.fn().mockImplementation(async ({ data }) => ({
            id: 'att-1',
            assessmentId: 'a1',
            attemptNumber: 1,
            ...data,
          })),
        },
        assessmentAnswer: {
          deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
      };
      const prisma = {
        assessment: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
        $transaction: jest.fn((cb: any) => cb(tx)),
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      // Submit matching MULTI_SELECT set, but substring trap "not hPa actually kPa" for SHORT_ANSWER
      const result = await service.submitAssessment('u1', Role.TRAINEE, 'a1', {
        attemptId: 'att-1',
        timeTakenSec: 9999,
        answers: [
          { questionId: 'q-ms', selectedOptionIds: ['ms-1', 'ms-2'] },
          { questionId: 'q-sa', textAnswer: 'not hPa actually kPa' },
        ],
      });

      expect(result.score).toBe(5);
      expect(result.passed).toBe(false);
      // Server-computed duration instead of spoofed 9999
      expect(result.timeTakenSec).toBeLessThan(120);
    });

    it('rejects MULTI_SELECT submission containing invalid option IDs', async () => {
      const tx = {
        assessment: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'a1',
            code: 'QUIZ-1',
            courseId: 'c1',
            status: AssessmentStatus.LIVE,
            maxAttempts: 2,
            passMarks: 5,
            totalMarks: 5,
            deadline: null,
            questions: [
              {
                id: 'q-ms',
                sequenceNumber: 1,
                prompt: 'Pick one',
                type: QuestionType.MULTI_SELECT,
                points: 5,
                options: [{ id: 'ms-1', text: 'Valid', indexNum: 0, isCorrect: true }],
              },
            ],
          }),
        },
        courseEnrollment: {
          findUnique: jest.fn().mockResolvedValue({ id: 'enr1', status: 'ENROLLED' }),
        },
        assessmentAttempt: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      };
      const prisma = {
        assessment: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
        $transaction: jest.fn((cb: any) => cb(tx)),
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      await expect(
        service.submitAssessment('u1', Role.TRAINEE, 'a1', {
          timeTakenSec: 10,
          answers: [{ questionId: 'q-ms', selectedOptionIds: ['forged-option-id'] }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects saveAssessmentAnswers when active timer is expired', async () => {
      const tx = {
        assessmentAttempt: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'att-1',
            status: 'IN_PROGRESS',
            expiresAt: new Date(Date.now() - 120_000),
            assessment: { courseId: null, questions: [] },
          }),
        },
      };
      const prisma = {
        $transaction: jest.fn((cb: any) => cb(tx)),
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      await expect(
        service.saveAssessmentAnswers('u1', Role.TRAINEE, 'a1', {
          attemptId: 'att-1',
          answers: [],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('uses historical questionSnapshot and returns Not recorded when timeTakenSec is null', async () => {
      const prisma = {
        assessment: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'a1',
            title: 'Archived Quiz',
            course: { title: 'Radar' },
            passMarks: 5,
            totalMarks: 5,
            timeLimitMinutes: 30,
            deadline: null,
            questions: [], // Even if live questions were later edited/removed!
            attempts: [
              {
                id: 'att-1',
                userId: 'u1',
                status: 'SUBMITTED',
                attemptNumber: 1,
                score: 5,
                maxScore: 5,
                percentage: 100,
                passed: true,
                gradingStatus: 'GRADED',
                timeTakenSec: null,
                submittedAt: new Date('2026-12-01T10:00:00Z'),
                questionSnapshot: [
                  {
                    id: 'q-snap-1',
                    sequenceNumber: 1,
                    prompt: 'Original Snapshot Question',
                    type: 'MCQ',
                    points: 5,
                    topic: 'Radar Basics',
                    explanation: 'Snapshot explanation',
                    options: [{ id: 'opt-1', text: 'Doppler Shift', isCorrect: true }],
                  },
                ],
                answers: [
                  {
                    questionId: 'q-snap-1',
                    selectedId: 'opt-1',
                    selectedIds: ['opt-1'],
                    textAnswer: null,
                    isCorrect: true,
                    marksAwarded: 5,
                  },
                ],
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

      const res = await service.getAssessmentResult('u1', 'a1');
      expect(res.timeTakenMinutes).toBeNull();
      expect(res.timeTakenLabel).toBe('Not recorded');
      expect(res.answerReview[0].prompt).toBe('Original Snapshot Question');
      expect(res.answerReview[0].yourAnswer).toBe('Doppler Shift');
    });
  });

  describe('evidence upload validation, notifications, library pagination, and profile diffing', () => {
    it('rejects spoofed PDF evidence lacking %PDF signature and oversize buffers', async () => {
      const service = new TraineeService(
        {} as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      await expect(
        service.uploadEvidence('u1', { provider: 'IMD' }, {
          originalname: 'fake.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.from('not a pdf payload'),
        } as any),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.uploadEvidence('u1', { provider: 'IMD' }, {
          originalname: 'huge.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
        } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('cleans up uploaded storage object if evidence DB record creation fails', async () => {
      const storage = createStorageMock();
      const prisma = {
        profileEvidence: {
          create: jest.fn().mockRejectedValue(new Error('DB failure')),
        },
      };
      const service = new TraineeService(prisma as any, storage as any, createRedisMock() as any);

      await expect(
        service.uploadEvidence('u1', { provider: 'IMD' }, {
          originalname: 'valid.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4 valid'),
        } as any),
      ).rejects.toThrow('DB failure');

      expect(storage.deleteObject).toHaveBeenCalledWith('evidence/u1/cert.pdf');
    });

    it('tracks announcement unread/read state per trainee via AnnouncementRead', async () => {
      const prisma = {
        notificationRecipient: {
          findMany: jest.fn().mockResolvedValue([]),
          updateMany: jest.fn(),
        },
        announcement: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'ann-1',
              title: 'Schedule Update',
              message: 'Lab starts at 10:00',
              createdAt: new Date('2026-12-01T09:00:00Z'),
            },
          ]),
          findUnique: jest.fn().mockResolvedValue({ id: 'ann-1' }),
        },
        announcementRead: {
          findMany: jest.fn().mockResolvedValue([]),
          upsert: jest.fn().mockResolvedValue({ announcementId: 'ann-1', userId: 'u1' }),
        },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      const unreadList = await service.getNotifications('u1');
      expect(unreadList[0]).toMatchObject({ id: 'announcement-ann-1', read: false });

      await service.markNotificationRead('u1', 'announcement-ann-1');
      expect(prisma.announcementRead.upsert).toHaveBeenCalledWith({
        where: { announcementId_userId: { announcementId: 'ann-1', userId: 'u1' } },
        create: { announcementId: 'ann-1', userId: 'u1' },
        update: {},
      });
    });

    it('validates phone numbers and preserves existing qualification IDs on profile update', async () => {
      const tx = {
        userQualification: {
          findMany: jest.fn().mockResolvedValue([{ id: 'qual-existing' }, { id: 'qual-removed' }]),
          deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          update: jest.fn().mockResolvedValue({ id: 'qual-existing' }),
          create: jest.fn().mockResolvedValue({ id: 'qual-new' }),
        },
        userWorkExperience: {
          findMany: jest.fn().mockResolvedValue([]),
          deleteMany: jest.fn(),
          create: jest.fn(),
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

      await expect(service.updateProfile('u1', { phone: 'invalid-abc' })).rejects.toThrow(
        BadRequestException,
      );

      await service.updateProfile('u1', {
        qualifications: [
          { id: 'qual-existing', degree: 'B.Sc Physics', institution: 'DU', year: '2020' },
          { degree: 'M.Sc Meteorology', institution: 'IITM', year: '2022' },
        ],
      });

      expect(tx.userQualification.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['qual-removed'] }, userId: 'u1' },
      });
      expect(tx.userQualification.update).toHaveBeenCalledWith({
        where: { id: 'qual-existing' },
        data: { degree: 'B.Sc Physics', institution: 'DU', year: '2020' },
      });
      expect(tx.userQualification.create).toHaveBeenCalledWith({
        data: { userId: 'u1', degree: 'M.Sc Meteorology', institution: 'IITM', year: '2022' },
      });
    });

    it('paginates library courses with enrolled courses prioritized first', async () => {
      const makeCourse = (id: string, title: string, enrolled: boolean) => ({
        id,
        code: id.toUpperCase(),
        title,
        enrollments: enrolled ? [{ id: `e-${id}`, completionPercentage: 20, status: 'IN_PROGRESS' }] : [],
        materials: [],
      });
      const prisma = {
        course: {
          findMany: jest.fn().mockResolvedValue([
            makeCourse('c1', 'Catalog Only', false),
            makeCourse('c2', 'Enrolled Radar Course', true),
            makeCourse('c3', 'Another Catalog Course', false),
          ]),
        },
      };
      const service = new TraineeService(
        prisma as any,
        createStorageMock() as any,
        createRedisMock() as any,
      );

      const page1 = await service.getLibraryPaginated('u1', { page: 1, limit: 2 });
      expect(page1.total).toBe(3);
      expect(page1.totalPages).toBe(2);
      expect(page1.items[0].courseId).toBe('c2');

      const searched = await service.getLibraryPaginated('u1', { search: 'Radar' });
      expect(searched.total).toBe(1);
      expect(searched.items[0].courseId).toBe('c2');
    });
  });
});
