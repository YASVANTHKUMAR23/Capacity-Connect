import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { AssessmentStatus, AssessmentType, CourseLevel, CourseStatus, QuestionType, Role } from '@prisma/client';
import { TrainerService } from './trainer.service';

describe('TrainerService - Courses', () => {
  let service: TrainerService;
  let prisma: any;
  let r2Storage: any;
  let events: any;
  let redis: any;

  beforeEach(() => {
    prisma = {
      courseCategory: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      course: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      courseTrainer: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      courseModule: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
        count: jest.fn(),
      },
      courseLesson: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
        count: jest.fn(),
      },
      lessonProgress: {
        count: jest.fn(),
        deleteMany: jest.fn(),
      },
      assessment: {
        findUnique: jest.fn(),
        count: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      assessmentAttempt: {
        count: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      assessmentAnswer: {
        findMany: jest.fn(),
        update: jest.fn(),
      },
      learningMaterial: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
      courseEnrollment: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      user: {
        findMany: jest.fn(),
      },
      notification: {
        create: jest.fn(),
      },
      notificationRecipient: {
        createMany: jest.fn(),
      },
      interventionNote: {
        findMany: jest.fn(),
        create: jest.fn(),
      },
      $transaction: jest.fn((arg: any) => (typeof arg === 'function' ? arg(prisma) : Promise.all(arg))),
    };

    r2Storage = {
      uploadBuffer: jest.fn().mockResolvedValue({ key: 'k', provider: 'NEON_OBJECT_STORAGE' }),
      deleteObject: jest.fn().mockResolvedValue(undefined),
      getObjectStream: jest.fn(),
      sanitizeFilename: jest.fn((n: string) => n),
    };
    events = { emit: jest.fn() };
    redis = { cleanupByPrefix: jest.fn().mockResolvedValue(undefined) };

    const emailService = {
      sendReminderEmail: jest.fn().mockResolvedValue({ sent: true, providerConfigured: true }),
    };

    service = new TrainerService(prisma, r2Storage, redis, events, emailService as any);
  });

  it('creates a draft course with rating=0 and does not emit course.published', async () => {
    prisma.courseCategory.findFirst.mockResolvedValue({ id: 'cat-1', name: 'Tropical Meteorology' });
    prisma.course.findFirst.mockResolvedValue(null);
    prisma.course.create.mockResolvedValue({
      id: 'course-1',
      code: 'MET-101',
      title: 'Cyclone Genesis',
      description: 'Course desc',
      imageUrl: null,
      level: CourseLevel.INTERMEDIATE,
      language: 'English',
      duration: '4 weeks',
      learningObjectives: ['Obj 1'],
      tags: ['cyclone'],
      status: CourseStatus.DRAFT,
      updatedAt: new Date('2026-12-05T00:00:00Z'),
      category: { id: 'cat-1', name: 'Tropical Meteorology' },
      modules: [],
    });

    const result = await service.createCourse('trainer-1', {
      title: 'Cyclone Genesis',
      code: 'MET-101',
      category: 'Tropical Meteorology',
      status: 'Draft',
      learningObjectives: ['Obj 1'],
      tags: ['cyclone'],
    });

    expect(result.status).toBe('Draft');
    expect(result.rating).toBe(0);
    expect(result.enrolled).toBe(0);
    expect(result.completionRate).toBe(0);
    expect(events.emit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'course.updated', courseId: 'course-1' }),
    );
    expect(events.emit).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'course.published' }),
    );
  });

  it('rejects duplicate course code with ConflictException', async () => {
    prisma.courseCategory.findFirst.mockResolvedValue({ id: 'cat-1', name: 'General Meteorology' });
    prisma.course.findFirst.mockResolvedValue({ id: 'existing-course' });

    await expect(
      service.createCourse('trainer-1', { title: 'Test', code: 'MET-101' }),
    ).rejects.toThrow(ConflictException);
  });

  it('denies updateCourse when trainer does not own or co-teach the course', async () => {
    prisma.course.findUnique.mockResolvedValue({
      id: 'course-1',
      authorId: 'other-trainer',
      trainers: [],
    });
    prisma.courseTrainer.findFirst.mockResolvedValue(null);

    await expect(
      service.updateCourse('trainer-1', 'course-1', { title: 'Hijack' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents deleting a module that has existing learner progress', async () => {
    prisma.courseModule.findUnique.mockResolvedValue({ courseId: 'course-1' });
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', authorId: 'trainer-1', trainers: [] });
    prisma.lessonProgress.count.mockResolvedValue(3);

    await expect(service.deleteModule('trainer-1', 'mod-1')).rejects.toThrow(BadRequestException);
  });

  it('prevents deleting a lesson that has existing learner progress', async () => {
    prisma.courseLesson.findUnique.mockResolvedValue({
      id: 'les-1',
      module: { courseId: 'course-1' },
    });
    prisma.course.findUnique.mockResolvedValue({ id: 'course-1', authorId: 'trainer-1', trainers: [] });
    prisma.lessonProgress.count.mockResolvedValue(2);

    await expect(service.deleteLesson('trainer-1', 'les-1')).rejects.toThrow(BadRequestException);
  });

  it('returns empty trainees array when trainer has no courses (no fallback)', async () => {
    prisma.courseTrainer.findMany.mockResolvedValue([]);
    prisma.course.findMany.mockResolvedValue([]);

    const result = await service.getTrainees('trainer-empty');
    expect(result).toEqual([]);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('maps trainee with null avgScore when no attempts and preserves multi-enrollments', async () => {
    prisma.courseTrainer.findMany.mockResolvedValue([{ courseId: 'c1' }, { courseId: 'c2' }]);
    prisma.course.findMany.mockResolvedValue([]);
    prisma.user.findMany.mockResolvedValue([
      {
        id: 't1',
        fullName: 'Asha Rao',
        email: 'asha@imd.gov.in',
        lastLoginAt: null,
        profile: null,
        traineeProfile: null,
        enrollments: [
          {
            courseId: 'c1',
            status: 'IN_PROGRESS',
            completionPercentage: 50,
            enrolledAt: new Date('2026-11-01T00:00:00Z'),
            course: { title: 'Course One', modules: [{ id: 'm1' }] },
          },
          {
            courseId: 'c2',
            status: 'COMPLETED',
            completionPercentage: 100,
            enrolledAt: new Date('2026-10-01T00:00:00Z'),
            course: { title: 'Course Two', modules: [{ id: 'm2' }] },
          },
        ],
        assessmentAttempts: [],
      },
    ]);

    const result = await service.getTrainees('trainer-1');
    expect(result).toHaveLength(1);
    expect(result[0].avgScore).toBeNull();
    expect(result[0].division).toBeNull();
    expect(result[0].lastActive).toBeNull();
    expect(result[0].enrollments).toHaveLength(2);
    expect(result[0].initials).toBe('AR');
  });

  it('rejects sendReminder for trainee not enrolled in trainer courses', async () => {
    prisma.courseTrainer.findMany.mockResolvedValue([{ courseId: 'c1' }]);
    prisma.course.findMany.mockResolvedValue([]);
    prisma.courseEnrollment.findMany.mockResolvedValue([]);

    await expect(
      service.sendReminder('trainer-1', {
        traineeIds: ['unrelated-trainee'],
        subject: 'Hello',
        message: 'Check course',
        channels: { email: true, inApp: true },
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('persists and reads trainee intervention notes only for authorized trainer', async () => {
    prisma.courseTrainer.findMany.mockResolvedValue([{ courseId: 'c1' }]);
    prisma.course.findMany.mockResolvedValue([]);
    prisma.courseEnrollment.findFirst.mockResolvedValue({ id: 'enr-1' });
    prisma.interventionNote.create.mockResolvedValue({
      id: 'note-1',
      note: 'Reviewed module 1',
      courseId: 'c1',
      course: { id: 'c1', title: 'Course One' },
      trainer: { fullName: 'Dr. Trainer' },
      createdAt: new Date('2026-12-05T00:00:00Z'),
    });

    const created = await service.addTraineeNote('trainer-1', 't1', 'Reviewed module 1', 'c1');
    expect(created.id).toBe('note-1');
    expect(created.note).toBe('Reviewed module 1');
    expect(created.author).toBe('Dr. Trainer');
  });

  it('computes enrollmentDistribution and excludes DROPPED enrollments in getCourses', async () => {
    prisma.courseTrainer.findMany.mockResolvedValue([{ courseId: 'c1' }]);
    prisma.course.findMany.mockResolvedValue([
      {
        id: 'c1',
        code: 'MET-1',
        title: 'Course 1',
        description: 'Desc',
        imageUrl: null,
        level: CourseLevel.INTERMEDIATE,
        language: 'English',
        duration: '4 weeks',
        learningObjectives: [],
        tags: [],
        status: CourseStatus.ACTIVE,
        updatedAt: new Date('2026-12-05T00:00:00Z'),
        category: { name: 'Synoptic' },
        modules: [],
        enrollments: [
          { id: 'e1', status: 'COMPLETED', completionPercentage: 100 },
          { id: 'e2', status: 'IN_PROGRESS', completionPercentage: 50 },
          { id: 'e3', status: 'ENROLLED', completionPercentage: 0 },
          { id: 'e4', status: 'DROPPED', completionPercentage: 10 },
        ],
        reviews: [],
      },
    ]);
    prisma.learningMaterial.findMany.mockResolvedValue([]);

    const courses = await service.getCourses('trainer-1');
    expect(courses[0].enrolled).toBe(3);
    expect(courses[0].completed).toBe(1);
    expect(courses[0].avgProgress).toBe(50);
    expect(courses[0].enrollmentDistribution).toEqual({
      completed: 1,
      inProgress: 1,
      notStarted: 1,
    });
  });

  it('paginates enrollments via getTraineesPaginated with total and totalPages', async () => {
    prisma.courseTrainer.findMany.mockResolvedValue([{ courseId: 'c1' }]);
    prisma.course.findMany.mockResolvedValue([]);
    prisma.courseEnrollment.findMany.mockResolvedValue([
      {
        id: 'enr-1',
        courseId: 'c1',
        status: 'IN_PROGRESS',
        completionPercentage: 65,
        enrolledAt: new Date('2026-11-15T00:00:00Z'),
        course: { id: 'c1', title: 'Course 1' },
        user: {
          id: 't1',
          fullName: 'Asha Rao',
          email: 'asha@imd.gov.in',
          lastLoginAt: null,
          profile: { division: { name: 'RMC Pune' } },
          assessmentAttempts: [],
        },
      },
    ]);
    prisma.courseEnrollment.count.mockResolvedValue(12);

    const res = await service.getTraineesPaginated('trainer-1', { page: 2, limit: 5 });
    expect(res.total).toBe(12);
    expect(res.page).toBe(2);
    expect(res.limit).toBe(5);
    expect(res.totalPages).toBe(3);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].enrollment.progress).toBe(65);
    expect(res.data[0].enrollment.avgScore).toBeNull();
  });

  it('exports full filtered CSV with formula-injection protection', async () => {
    prisma.courseTrainer.findMany.mockResolvedValue([{ courseId: 'c1' }]);
    prisma.course.findMany.mockResolvedValue([]);
    prisma.courseEnrollment.findMany.mockResolvedValue([
      {
        id: 'enr-1',
        courseId: 'c1',
        status: 'IN_PROGRESS',
        completionPercentage: 40,
        enrolledAt: new Date('2026-11-01T00:00:00Z'),
        course: { id: 'c1', title: '=CMD("calc")' },
        user: {
          id: 't1',
          fullName: '+Malicious',
          email: 't1@imd.gov.in',
          profile: null,
          assessmentAttempts: [],
        },
      },
    ]);

    const csv = await service.exportTraineesCsv('trainer-1', {});
    expect(csv).toContain("'+Malicious");
    expect(csv).toContain("'=CMD(\"\"calc\"\")");
    expect(csv).toContain('No attempts');
  });

  it('returns PARTIAL status when in-app notification succeeds but email fails/not configured', async () => {
    prisma.courseTrainer.findMany.mockResolvedValue([{ courseId: 'c1' }]);
    prisma.course.findMany.mockResolvedValue([]);
    prisma.courseEnrollment.findMany.mockResolvedValue([{ userId: 't1' }]);
    prisma.notification.create.mockResolvedValue({ id: 'notif-1' });
    prisma.notificationRecipient.createMany.mockResolvedValue({ count: 1 });
    prisma.user.findMany.mockResolvedValue([{ email: 't1@imd.gov.in' }]);

    const emailFailService = new TrainerService(prisma, r2Storage, redis, events, {
      sendReminderEmail: jest.fn().mockResolvedValue({ sent: false, providerConfigured: false }),
    } as any);

    const res = await emailFailService.sendReminder('trainer-1', {
      traineeIds: ['t1'],
      subject: 'Reminder',
      message: 'Body',
      channels: { email: true, inApp: true },
    });

    expect(res.success).toBe(true);
    expect(res.status).toBe('PARTIAL');
    expect(res.channels.inApp.delivered).toBe(true);
    expect(res.channels.email.delivered).toBe(false);
  });

  it('denies Trainer A from downloading Trainer B private resource', async () => {
    prisma.learningMaterial.findUnique.mockResolvedValue({
      id: 'mat-1',
      courseId: 'c-other',
      uploaderId: 'trainer-b',
      fileUrl: 'neon://library/c-other/file.pdf',
    });
    prisma.course.findUnique.mockResolvedValue({
      id: 'c-other',
      authorId: 'trainer-b',
      trainers: [],
    });

    await expect(
      service.getLibraryFileForDownload('trainer-a', Role.TRAINER, 'mat-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('denies Trainer A from previewing Trainer B staged upload', async () => {
    await expect(
      service.verifyStorageObjectAccess('trainer-a', Role.TRAINER, 'staging/trainer-b/secret.pdf'),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.verifyStorageObjectAccess('trainer-a', Role.TRAINER, 'staging/trainer-a/own.pdf'),
    ).resolves.toBe('staging/trainer-a/own.pdf');
  });

  it('denies unauthorized recordLibraryView increment', async () => {
    prisma.learningMaterial.findUnique.mockResolvedValue({
      id: 'mat-private',
      courseId: null,
      uploaderId: 'trainer-b',
    });

    await expect(
      service.recordLibraryView('trainer-a', Role.TRAINER, 'mat-private'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('cleans up uploaded storage object when uploadLibraryFile DB creation fails', async () => {
    prisma.course.findUnique.mockResolvedValue({ id: 'c1', authorId: 'trainer-1', trainers: [] });
    prisma.learningMaterial.findFirst.mockResolvedValue(null);
    prisma.learningMaterial.create.mockRejectedValue(new Error('DB write error'));

    const pdfBuffer = Buffer.from('%PDF-1.4 sample pdf');
    await expect(
      service.uploadLibraryFile(
        'trainer-1',
        Role.TRAINER,
        {
          originalname: 'guide.pdf',
          mimetype: 'application/pdf',
          size: pdfBuffer.length,
          buffer: pdfBuffer,
        } as any,
        { courseId: 'c1', title: 'Guide' },
      ),
    ).rejects.toThrow('DB write error');

    expect(r2Storage.deleteObject).toHaveBeenCalledTimes(1);
  });

  it('hashes file.buffer in replaceLibraryFile and cleans up new object if DB update fails', async () => {
    prisma.learningMaterial.findUnique.mockResolvedValue({
      id: 'mat-1',
      courseId: 'c1',
      collection: 'TRAINER_LIBRARY',
      fileUrl: 'neon://materials/c1/old.pdf',
    });
    prisma.course.findUnique.mockResolvedValue({ id: 'c1', authorId: 'trainer-1', trainers: [] });
    prisma.learningMaterial.findFirst.mockResolvedValue(null);
    prisma.learningMaterial.update.mockRejectedValue(new Error('DB update failed'));

    const pdfBuffer = Buffer.from('%PDF-1.4 replacement');
    await expect(
      service.replaceLibraryFile('trainer-1', Role.TRAINER, 'mat-1', {
        originalname: 'new.pdf',
        mimetype: 'application/pdf',
        size: pdfBuffer.length,
        buffer: pdfBuffer,
      } as any),
    ).rejects.toThrow('DB update failed');

    expect(r2Storage.uploadBuffer).toHaveBeenCalledTimes(1);
    expect(r2Storage.deleteObject).toHaveBeenCalledWith(expect.stringContaining('materials/c1/'));
  });

  it('rejects spoofed PDF extension when magic bytes do not match', () => {
    expect(() =>
      service.validateFileSignature(Buffer.from('NOT_A_PDF_SCRIPT'), 'malicious.pdf'),
    ).toThrow(BadRequestException);
  });

  it('blocks question modification in updateAssessment when attempts already exist', async () => {
    prisma.assessment.findUnique.mockResolvedValue({
      id: 'asmt-1',
      courseId: 'c1',
      status: AssessmentStatus.DRAFT,
      totalMarks: 10,
      passMarks: 5,
      course: { authorId: 'trainer-1', trainers: [] },
    });
    prisma.assessmentAttempt.count.mockResolvedValue(3);

    await expect(
      service.updateAssessment('trainer-1', Role.TRAINER, 'asmt-1', {
        questions: [
          {
            prompt: 'New Q',
            type: QuestionType.MCQ,
            points: 10,
            options: ['A', 'B'],
            correctIndex: 0,
          },
        ],
      } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('sets PARTIALLY_GRADED and isCorrect=false for partial marks when subjective answers remain pending', async () => {
    prisma.assessmentAttempt.findUnique.mockResolvedValue({
      id: 'att-1',
      assessmentId: 'asmt-1',
      maxScore: 10,
      assessment: {
        id: 'asmt-1',
        courseId: 'c1',
        totalMarks: 10,
        passMarks: 6,
        course: { authorId: 'trainer-1', trainers: [] },
        questions: [
          { id: 'q1', type: QuestionType.SHORT_ANSWER, points: 5 },
          { id: 'q2', type: QuestionType.DESCRIPTIVE, points: 5 },
        ],
      },
      answers: [
        { id: 'ans-1', questionId: 'q1', feedback: null, marksAwarded: 0 },
        { id: 'ans-2', questionId: 'q2', feedback: null, marksAwarded: 0 },
      ],
    });
    prisma.assessment.findUnique.mockResolvedValue({
      id: 'asmt-1',
      course: { authorId: 'trainer-1', trainers: [] },
    });
    prisma.assessmentAnswer.update.mockResolvedValue({});
    prisma.assessmentAnswer.findMany.mockResolvedValue([
      { id: 'ans-1', questionId: 'q1', marksAwarded: 2, feedback: 'Partial credit' },
      { id: 'ans-2', questionId: 'q2', marksAwarded: 0, feedback: null },
    ]);
    prisma.assessmentAttempt.update.mockImplementation(({ data }: any) => Promise.resolve(data));

    const updated = await service.gradeAttempt('trainer-1', Role.TRAINER, 'att-1', {
      grades: [{ answerId: 'ans-1', marksAwarded: 2, feedback: 'Partial credit' }],
    });

    expect(prisma.assessmentAnswer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ans-1' },
        data: expect.objectContaining({ marksAwarded: 2, isCorrect: false }),
      }),
    );
    expect(updated.gradingStatus).toBe('PARTIALLY_GRADED');
    expect(updated.score).toBe(2);
  });

  it('returns Not provided division, Not recorded time, and formula-safe CSV in assessment results/export', async () => {
    prisma.assessment.findUnique.mockResolvedValue({
      id: 'asmt-1',
      title: 'Final Exam',
      type: AssessmentType.FINAL,
      status: AssessmentStatus.LIVE,
      totalMarks: 10,
      passMarks: 5,
      timeLimitMinutes: 30,
      maxAttempts: 1,
      shuffleQuestions: false,
      detectTabSwitching: false,
      showAnswersAfterDeadline: false,
      courseId: 'c1',
      course: { id: 'c1', title: 'Synoptic', authorId: 'trainer-1', trainers: [], _count: { enrollments: 1 } },
      module: null,
      questions: [],
      attempts: [
        {
          id: 'att-1',
          attemptNumber: 1,
          score: 8,
          maxScore: 10,
          percentage: 80,
          passed: true,
          timeTakenSec: null,
          tabSwitchCount: 0,
          gradingStatus: 'GRADED',
          submittedAt: new Date('2026-12-05T10:00:00Z'),
          user: { id: 'u1', fullName: '  =Evil, User', email: 'u1@imd.gov.in', profile: null },
          answers: [],
        },
      ],
      createdAt: new Date('2026-12-01T00:00:00Z'),
      updatedAt: new Date('2026-12-05T00:00:00Z'),
    });

    const results = await service.getAssessmentResults('trainer-1', Role.TRAINER, 'asmt-1');
    expect(results.submissions[0].division).toBe('Not provided');
    expect(results.submissions[0].timeTakenMins).toBeNull();
    expect(results.submissions[0].timeTakenLabel).toBe('Not recorded');

    const { csv } = await service.exportAssessmentResultsCsv('trainer-1', Role.TRAINER, 'asmt-1');
    expect(csv).toContain("\"'  =Evil, User\"");
    expect(csv).toContain('Not provided');
    expect(csv).toContain('Not recorded');
  });
});
