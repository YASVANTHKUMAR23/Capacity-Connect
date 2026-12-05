import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { CourseLevel, CourseStatus } from '@prisma/client';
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
        count: jest.fn(),
      },
      learningMaterial: {
        findMany: jest.fn(),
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
      $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
    };

    r2Storage = {
      uploadBuffer: jest.fn(),
      deleteObject: jest.fn(),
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
});
