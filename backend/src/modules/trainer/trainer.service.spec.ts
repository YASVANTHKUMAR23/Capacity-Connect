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
      $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
    };

    r2Storage = {
      uploadBuffer: jest.fn(),
      deleteObject: jest.fn(),
    };
    events = { emit: jest.fn() };
    redis = { cleanupByPrefix: jest.fn().mockResolvedValue(undefined) };

    service = new TrainerService(prisma, r2Storage, redis, events);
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
});
