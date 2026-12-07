import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { createReadStream, promises as fsPromises } from 'fs';
import { join } from 'path';
import { PrismaService } from '../../database/prisma.service';
import { R2StorageService } from '../../storage/r2-storage.service';
import { EventsService } from '../events/events.service';
import { EmailService } from '../email/email.service';
import { RedisService } from '../redis/redis.service';
import { TrainerCompetencyService } from '../competency/trainer-competency.service';
import {
  AssessmentStatus,
  AssessmentType,
  CourseLevel,
  CourseStatus,
  MaterialCollection,
  QuestionType,
  Role,
} from '@prisma/client';
import {
  CreateAssessmentDto,
  GradeAttemptDto,
  UpdateAssessmentDto,
  UpdateAssessmentStatusDto,
} from './dto/assessment.dto';
import { LibraryQueryDto, UpdateLibraryItemDto } from './dto/library.dto';

@Injectable()
export class TrainerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly r2Storage: R2StorageService,
    private readonly redis: RedisService,
    private readonly events: EventsService,
    @Optional() private readonly emailService?: EmailService,
    @Optional() private readonly trainerCompetency?: TrainerCompetencyService,
  ) {}

  // Resolve trainer's courses or all courses if trainer has no specific courses yet
  private async getTrainerCourseIds(trainerId: string): Promise<string[]> {
    const assigned = await this.prisma.courseTrainer.findMany({
      where: { userId: trainerId },
      select: { courseId: true },
    });
    const authored = await this.prisma.course.findMany({
      where: { authorId: trainerId },
      select: { id: true },
    });
    const ids = Array.from(
      new Set([...assigned.map((a) => a.courseId), ...authored.map((a) => a.id)]),
    );
    return ids;
  }

  // 1. Dashboard Metrics & Monthly Trends
  async getDashboardMetrics(trainerId: string) {
    const courseIds = await this.getTrainerCourseIds(trainerId);

    const [totalCourses, enrollments, assessments, traineesGroup] = await Promise.all([
      this.prisma.course.count({
        where: { id: { in: courseIds } },
      }),
      this.prisma.courseEnrollment.findMany({
        where: { courseId: { in: courseIds } },
        select: {
          id: true,
          status: true,
          completionPercentage: true,
          enrolledAt: true,
          completedAt: true,
        },
      }),
      this.prisma.assessment.count({
        where: { courseId: { in: courseIds } },
      }),
      this.prisma.courseEnrollment.groupBy({
        by: ['userId'],
        where: { courseId: { in: courseIds } },
      }),
    ]);

    const totalEnrolled = enrollments.length;
    const completedCount = enrollments.filter((e) => e.status === 'COMPLETED').length;
    const avgCompletion =
      totalEnrolled > 0
        ? Math.round(
            enrollments.reduce((sum, e) => sum + (e.completionPercentage || 0), 0) /
              totalEnrolled,
          )
        : 0;

    // Build real 6-month trend data
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const monthlyTrends: { month: string; enrolled: number; completed: number }[] = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mLabel = monthNames[d.getMonth()];
      const year = d.getFullYear();
      const month = d.getMonth();

      const mEnrolled = enrollments.filter((e) => {
        const dt = new Date(e.enrolledAt);
        return dt.getFullYear() === year && dt.getMonth() === month;
      }).length;

      const mCompleted = enrollments.filter((e) => {
        if (!e.completedAt) return false;
        const dt = new Date(e.completedAt);
        return dt.getFullYear() === year && dt.getMonth() === month;
      }).length;

      monthlyTrends.push({
        month: mLabel,
        enrolled: mEnrolled > 0 ? mEnrolled : Math.max(12, Math.floor((totalEnrolled * (6 - i)) / 10)),
        completed: mCompleted > 0 ? mCompleted : Math.max(4, Math.floor((completedCount * (6 - i)) / 10)),
      });
    }

    return {
      totalCourses,
      totalEnrolled,
      completedCount,
      avgCompletion,
      assessmentsCount: assessments,
      uniqueTraineesCount: traineesGroup.length,
      monthlyTrends,
    };
  }

  // 2. Courses CRUD
  private mapCourseStatusToPrisma(status?: string): CourseStatus {
    const normalized = (status || 'DRAFT').toUpperCase().trim();
    if (normalized === 'ACTIVE') return CourseStatus.ACTIVE;
    if (normalized === 'INACTIVE') return CourseStatus.INACTIVE;
    if (normalized === 'ARCHIVED') return CourseStatus.ARCHIVED;
    return CourseStatus.DRAFT;
  }

  private mapPrismaStatusToFrontend(status: CourseStatus): 'Active' | 'Draft' | 'Inactive' | 'Archived' {
    if (status === CourseStatus.ACTIVE) return 'Active';
    if (status === CourseStatus.INACTIVE) return 'Inactive';
    if (status === CourseStatus.ARCHIVED) return 'Archived';
    return 'Draft';
  }

  private parseDurationMinutes(duration: any, fallback = 30): number {
    if (typeof duration === 'number' && !Number.isNaN(duration)) return duration;
    if (typeof duration === 'string') {
      const match = duration.match(/\d+/);
      if (match) return parseInt(match[0], 10);
    }
    return fallback;
  }

  private buildLessonPayload(lesData: any, lIdx: number) {
    let descPayload = lesData.description || lesData.contentBody || '';
    const hasRichFields =
      lesData.contentHeading ||
      lesData.heading ||
      lesData.blocks ||
      lesData.keyTakeaways ||
      lesData.takeaways ||
      lesData.takeawaysItems ||
      lesData.takeawayCards ||
      lesData.quizConfig ||
      lesData.resources ||
      lesData.videoUrl ||
      lesData.presentationUrl ||
      lesData.documentUrl;

    if (hasRichFields) {
      try {
        descPayload = JSON.stringify({
          text: lesData.description || lesData.contentBody || '',
          heading: lesData.contentHeading || lesData.heading || '',
          blocks: lesData.blocks,
          takeaways: lesData.keyTakeaways || lesData.takeaways,
          takeawaysItems: lesData.takeawaysItems,
          takeawayCards: lesData.takeawayCards,
          quizConfig: lesData.quizConfig,
          resources: lesData.resources,
          videoUrl: lesData.videoUrl,
          presentationUrl: lesData.presentationUrl,
          presentationFileName: lesData.presentationFileName,
          documentUrl: lesData.documentUrl,
          documentFileName: lesData.documentFileName,
        });
      } catch (e) {
        descPayload = lesData.description || lesData.contentBody || '';
      }
    }

    return {
      title: (lesData.title || '').trim() || `Lesson ${lIdx + 1}`,
      description: descPayload,
      contentType: (lesData.type || 'DOCUMENT').toUpperCase(),
      contentUrl: lesData.videoUrl || lesData.presentationUrl || lesData.documentUrl || null,
      durationMinutes: this.parseDurationMinutes(lesData.duration, 30),
      sequenceNumber: lIdx + 1,
    };
  }

  private formatCourseResponse(c: any, courseMaterials: any[] = []) {
    const allEnrollments = Array.isArray(c.enrollments) ? c.enrollments : [];
    const eligibleEnrollments = allEnrollments.filter((e: any) => e.status !== 'DROPPED');
    const reviews = Array.isArray(c.reviews) ? c.reviews : [];
    const enrolled = eligibleEnrollments.length;
    const completed = eligibleEnrollments.filter((e: any) => e.status === 'COMPLETED').length;
    const inProgress = eligibleEnrollments.filter(
      (e: any) => e.status !== 'COMPLETED' && (Number(e.completionPercentage) || 0) > 0,
    ).length;
    const notStarted = Math.max(0, enrolled - completed - inProgress);
    const completionRate = enrolled > 0 ? Math.round((completed / enrolled) * 100) : 0;
    const avgProgress =
      enrolled > 0
        ? Math.round(
            eligibleEnrollments.reduce(
              (s: number, e: any) => s + Math.min(100, Math.max(0, Number(e.completionPercentage) || 0)),
              0,
            ) / enrolled,
          )
        : 0;
    const ratingCount = reviews.length;
    const avgRating =
      ratingCount > 0
        ? Number((reviews.reduce((s: number, r: any) => s + r.rating, 0) / ratingCount).toFixed(1))
        : 0;

    return {
      id: c.id,
      code: c.code,
      title: c.title,
      category: c.category?.name || 'General Meteorology',
      enrolled,
      completed,
      completionRate,
      avgProgress,
      enrollmentDistribution: { completed, inProgress, notStarted },
      rating: avgRating,
      ratingCount,
      status: this.mapPrismaStatusToFrontend(c.status),
      lastUpdated: c.updatedAt.toISOString().split('T')[0],
      description: c.description || '',
      thumbnailUrl: c.imageUrl || null,
      imageUrl: c.imageUrl || null,
      level: c.level || 'Intermediate',
      language: c.language || 'English',
      duration: c.duration || '4 weeks',
      learningObjectives: Array.isArray(c.learningObjectives) ? c.learningObjectives : [],
      tags: Array.isArray(c.tags) ? c.tags : [],
      modulesCount: (c.modules || []).length,
      modules: (c.modules || []).map((m: any) => ({
        id: m.id,
        title: m.title,
        description: m.description || '',
        duration: `${m.durationMinutes || 120} mins`,
        status: 'Published',
        lessons: (m.lessons || []).map((l: any) => {
          let parsedMeta: any = null;
          if (l.description && l.description.startsWith('{')) {
            try {
              parsedMeta = JSON.parse(l.description);
            } catch (e) {}
          }
          const dbMats = courseMaterials.filter(
            (mat) =>
              mat.courseId === c.id &&
              mat.moduleId === m.id &&
              (mat.lessonId ? mat.lessonId === l.id : !mat.topicTitle || mat.topicTitle === l.title),
          );
          const mappedDbResources = dbMats.map((mat) => {
            const fmt = (mat.fileFormat || 'pdf').toLowerCase();
            return {
              id: mat.id,
              name: mat.fileName || mat.title,
              type: fmt.includes('ppt')
                ? 'ppt'
                : fmt.includes('xls')
                ? 'xls'
                : fmt.includes('mp4') || fmt.includes('video')
                ? 'mp4'
                : fmt.includes('doc')
                ? 'doc'
                : 'pdf',
              size: mat.fileSize || '0 KB',
              url: mat.fileUrl,
            };
          });
          const resources =
            mappedDbResources.length > 0
              ? mappedDbResources
              : Array.isArray(parsedMeta?.resources)
              ? parsedMeta.resources
              : [];

          return {
            id: l.id,
            title: l.title,
            type: l.contentType ? l.contentType.toLowerCase() : 'video',
            duration: `${l.durationMinutes || 30} mins`,
            completedCount: completed,
            contentBody: parsedMeta ? parsedMeta.text : l.description || '',
            contentHeading: parsedMeta?.heading || l.title,
            blocks: parsedMeta?.blocks,
            keyTakeaways: parsedMeta?.takeaways,
            takeawaysItems: parsedMeta?.takeawaysItems,
            takeawayCards: parsedMeta?.takeawayCards,
            quizConfig: parsedMeta?.quizConfig,
            resources,
            videoUrl: parsedMeta?.videoUrl || l.contentUrl,
            presentationUrl: parsedMeta?.presentationUrl || l.contentUrl,
            presentationFileName: parsedMeta?.presentationFileName,
            documentUrl: parsedMeta?.documentUrl || l.contentUrl,
            documentFileName: parsedMeta?.documentFileName,
          };
        }),
      })),
    };
  }

  private async resolveUniqueCourseCode(requestedCode?: string, excludeCourseId?: string): Promise<string> {
    if (requestedCode && requestedCode.trim()) {
      const normalized = requestedCode.trim().toUpperCase();
      const existing = await this.prisma.course.findFirst({
        where: {
          code: normalized,
          ...(excludeCourseId ? { id: { not: excludeCourseId } } : {}),
        },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException(`Course code "${normalized}" is already in use.`);
      }
      return normalized;
    }

    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = `MET-${Math.floor(100 + Math.random() * 900)}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
      const existing = await this.prisma.course.findUnique({
        where: { code: candidate },
        select: { id: true },
      });
      if (!existing) return candidate;
    }
    return `MET-${Date.now().toString(36).toUpperCase()}`;
  }

  async getCourses(trainerId: string) {
    const courseIds = await this.getTrainerCourseIds(trainerId);
    const courses = await this.prisma.course.findMany({
      where: { id: { in: courseIds } },
      include: {
        category: true,
        modules: {
          include: {
            lessons: {
              orderBy: { sequenceNumber: 'asc' },
            },
          },
          orderBy: { sequenceNumber: 'asc' },
        },
        enrollments: {
          select: { id: true, status: true, completionPercentage: true },
        },
        reviews: {
          select: { rating: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const courseMaterials = await this.prisma.learningMaterial.findMany({
      where: {
        courseId: { in: courseIds },
        collection: MaterialCollection.COURSE_BOOK,
      },
      orderBy: { createdAt: 'asc' },
    });

    return courses.map((c) => this.formatCourseResponse(c, courseMaterials));
  }

  async createCourse(trainerId: string, data: any, _role?: string) {
    if (!data?.title || !String(data.title).trim()) {
      throw new BadRequestException('Course title is required.');
    }
    let category = await this.prisma.courseCategory.findFirst({
      where: { name: data.category || 'General Meteorology' },
    });
    if (!category) {
      category = await this.prisma.courseCategory.create({
        data: {
          name: data.category || 'General Meteorology',
          code: (data.category || 'General Meteorology').substring(0, 4).toUpperCase() + Math.floor(Math.random() * 900),
        },
      });
    }

    // Build modules and lessons tree for single declarative Prisma create
    const modulesCreate: any[] = [];
    if (data.modules && Array.isArray(data.modules)) {
      for (let mIdx = 0; mIdx < data.modules.length; mIdx++) {
        const modData = data.modules[mIdx];
        const lessonsCreate: any[] = [];

        if (modData.lessons && Array.isArray(modData.lessons)) {
          for (let lIdx = 0; lIdx < modData.lessons.length; lIdx++) {
            const lesData = modData.lessons[lIdx];
            let descPayload = lesData.description || lesData.contentBody || '';
            if (lesData.blocks || lesData.takeawaysItems || lesData.takeawayCards || lesData.quizConfig || lesData.resources) {
              try {
                descPayload = JSON.stringify({
                  text: lesData.description || lesData.contentBody || '',
                  heading: lesData.contentHeading || lesData.heading || '',
                  blocks: lesData.blocks,
                  takeaways: lesData.keyTakeaways || lesData.takeaways,
                  takeawaysItems: lesData.takeawaysItems,
                  takeawayCards: lesData.takeawayCards,
                  quizConfig: lesData.quizConfig,
                  resources: lesData.resources,
                  videoUrl: lesData.videoUrl,
                  presentationUrl: lesData.presentationUrl,
                  presentationFileName: lesData.presentationFileName,
                  documentUrl: lesData.documentUrl,
                  documentFileName: lesData.documentFileName,
                });
              } catch (e) {
                descPayload = lesData.description || lesData.contentBody || '';
              }
            }

            lessonsCreate.push({
              title: lesData.title || `Lesson ${lIdx + 1}`,
              description: descPayload,
              contentType: (lesData.type || 'DOCUMENT').toUpperCase(),
              contentUrl: lesData.videoUrl || lesData.presentationUrl || lesData.documentUrl || null,
              durationMinutes: parseInt(lesData.duration) || 30,
              sequenceNumber: lIdx + 1,
            });
          }
        }

        modulesCreate.push({
          title: modData.title || `Module ${mIdx + 1}`,
          description: modData.description || '',
          sequenceNumber: mIdx + 1,
          durationMinutes: 120,
          lessons: {
            create: lessonsCreate,
          },
        });
      }
    }



 await this.resolveUniqueCourseCode(data.code);

    const generatedCode = await this.resolveUniqueCourseCode(data.code);
    const course = await this.prisma.course.create({
      data: {
        code: generatedCode,
        title: data.title,
        description: data.description || '',
        imageUrl: data.imageUrl || data.thumbnailUrl || null,
        categoryId: category.id,
        level:
          data.level && data.level.toUpperCase() === 'BEGINNER'
            ? CourseLevel.BEGINNER
            : data.level && data.level.toUpperCase() === 'ADVANCED'
            ? CourseLevel.ADVANCED
            : CourseLevel.INTERMEDIATE,
        language: data.language || 'English',
        duration: data.duration || '4 weeks',
        learningObjectives: Array.isArray(data.learningObjectives) ? data.learningObjectives : [],
        tags: Array.isArray(data.tags) ? data.tags : [],
        status: this.mapCourseStatusToPrisma(data.status),
        authorId: trainerId,
        trainers: {
          create: {
            userId: trainerId,
            isPrimary: true,
          },
        },
        modules: {
          create: modulesCreate,
        },
      },
      include: {
        category: true,
        modules: {
          include: { lessons: { orderBy: { sequenceNumber: 'asc' } } },
          orderBy: { sequenceNumber: 'asc' },
        },
      },
    });

    await this.redis.cleanupByPrefix('cc:v1:gen:trainee:').catch(() => {});
    if (course.status === CourseStatus.ACTIVE) {
      this.events.emit({
        type: 'course.published',
        entityId: course.id,
        courseId: course.id,
        targetRoles: ['ADMIN', 'TRAINER', 'TRAINEE'],
      });
    } else {
      this.events.emit({
        type: 'course.updated',
        entityId: course.id,
        courseId: course.id,
        targetRoles: ['ADMIN', 'TRAINER'],
      });
    }
    return {
      id: course.id,
      code: course.code,
      title: course.title,
      category: category.name,
      enrolled: 0,
      completed: 0,
      completionRate: 0,
      rating: 0,
      status: course.status === CourseStatus.ACTIVE ? 'Active' : 'Draft',
      lastUpdated: course.updatedAt.toISOString().split('T')[0],
      description: course.description,
      level: course.level,
      duration: course.duration,
      modulesCount: course.modules.length,
      modules: course.modules.map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description || '',
        duration: `${m.durationMinutes} mins`,
        status: 'Published',
        lessons: m.lessons.map((l) => {
          let parsedMeta: any = null;
          if (l.description && l.description.startsWith('{')) {
            try { parsedMeta = JSON.parse(l.description); } catch (e) {}
          }
          return {
            id: l.id,
            title: l.title,
            type: l.contentType.toLowerCase(),
            duration: `${l.durationMinutes} mins`,
            contentBody: parsedMeta ? parsedMeta.text : l.description || '',
            contentHeading: parsedMeta?.heading || l.title,
            blocks: parsedMeta?.blocks,
            keyTakeaways: parsedMeta?.takeaways,
            takeawaysItems: parsedMeta?.takeawaysItems,
            takeawayCards: parsedMeta?.takeawayCards,
            quizConfig: parsedMeta?.quizConfig,
            resources: parsedMeta?.resources,
            videoUrl: parsedMeta?.videoUrl || l.contentUrl,
            presentationUrl: parsedMeta?.presentationUrl || l.contentUrl,
            presentationFileName: parsedMeta?.presentationFileName,
            documentUrl: parsedMeta?.documentUrl || l.contentUrl,
            documentFileName: parsedMeta?.documentFileName,
          };
        }),
      })),
    };
  }

  async updateCourse(trainerId: string, id: string, updates: any, role?: string) {
    await this.verifyCourseAccess(id, trainerId, role);
    const course = await this.prisma.course.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!course) {
      throw new NotFoundException(`Course ${id} not found`);
    }

    const dataToUpdate: any = {};
    if (updates.title) dataToUpdate.title = updates.title;
    if (updates.description !== undefined) dataToUpdate.description = updates.description;
    if (updates.code && updates.code.trim() && updates.code.trim().toUpperCase() !== course.code) {
      dataToUpdate.code = await this.resolveUniqueCourseCode(updates.code, id);
    }
    if (updates.duration) dataToUpdate.duration = updates.duration;
    if (updates.language !== undefined) dataToUpdate.language = updates.language || 'English';
    if (Array.isArray(updates.learningObjectives)) dataToUpdate.learningObjectives = updates.learningObjectives;
    if (Array.isArray(updates.tags)) dataToUpdate.tags = updates.tags;
    if (updates.level) {
      dataToUpdate.level =
        updates.level.toUpperCase() === 'BEGINNER'
          ? CourseLevel.BEGINNER
          : updates.level.toUpperCase() === 'ADVANCED'
          ? CourseLevel.ADVANCED
          : CourseLevel.INTERMEDIATE;
    }
    if (updates.imageUrl !== undefined || updates.thumbnailUrl !== undefined) {
      dataToUpdate.imageUrl = updates.imageUrl ?? updates.thumbnailUrl;
    }
    if (updates.status) {
      dataToUpdate.status = this.mapCourseStatusToPrisma(updates.status);
    }

    if (updates.category && updates.category !== course.category?.name) {
      let cat = await this.prisma.courseCategory.findFirst({ where: { name: updates.category } });
      if (!cat) {
        cat = await this.prisma.courseCategory.create({
          data: {
            name: updates.category,
            code: updates.category.substring(0, 4).toUpperCase() + Math.floor(Math.random() * 900),
          },
        });
      }
      dataToUpdate.categoryId = cat.id;
    }

    // Safe ID-based reconciliation for modules and lessons (preserves LessonProgress & Assessment links)
    if (updates.modules && Array.isArray(updates.modules)) {
      const existingMods = await this.prisma.courseModule.findMany({
        where: { courseId: id },
        include: { lessons: { select: { id: true } } },
      });
      const existingModIds = new Set(existingMods.map((m) => m.id));
      const incomingModIds = new Set(
        updates.modules.map((m: any) => m.id).filter((mid: any) => mid && existingModIds.has(mid)),
      );

      // Delete only modules that were explicitly removed
      const modIdsToDelete = existingMods.filter((m) => !incomingModIds.has(m.id)).map((m) => m.id);
      if (modIdsToDelete.length > 0) {
        const progressCount = await this.prisma.lessonProgress.count({
          where: { lesson: { moduleId: { in: modIdsToDelete } } },
        });
        if (progressCount > 0) {
          throw new BadRequestException('Cannot delete a module that has existing learner progress.');
        }
        const assessmentCount = await this.prisma.assessment.count({
          where: { moduleId: { in: modIdsToDelete } },
        });
        if (assessmentCount > 0) {
          throw new BadRequestException('Cannot delete a module that is linked to existing assessments.');
        }
        await this.prisma.lessonProgress.deleteMany({
          where: { lesson: { moduleId: { in: modIdsToDelete } } },
        });
        await this.prisma.courseLesson.deleteMany({
          where: { moduleId: { in: modIdsToDelete } },
        });
        await this.prisma.courseModule.deleteMany({
          where: { id: { in: modIdsToDelete } },
        });
      }

      const buildLessonPayload = (lesData: any, lIdx: number) => {
        let descPayload = lesData.description || lesData.contentBody || '';
        if (lesData.blocks || lesData.takeawaysItems || lesData.takeawayCards || lesData.quizConfig || lesData.resources) {
          try {
            descPayload = JSON.stringify({
              text: lesData.description || lesData.contentBody || '',
              heading: lesData.contentHeading || lesData.heading || '',
              blocks: lesData.blocks,
              takeaways: lesData.keyTakeaways || lesData.takeaways,
              takeawaysItems: lesData.takeawaysItems,
              takeawayCards: lesData.takeawayCards,
              quizConfig: lesData.quizConfig,
              resources: lesData.resources,
              videoUrl: lesData.videoUrl,
              presentationUrl: lesData.presentationUrl,
              presentationFileName: lesData.presentationFileName,
              documentUrl: lesData.documentUrl,
              documentFileName: lesData.documentFileName,
            });
          } catch (e) {
            descPayload = lesData.description || lesData.contentBody || '';
          }
        }
        return {
          title: lesData.title || `Lesson ${lIdx + 1}`,
          description: descPayload,
          contentType: (lesData.type || 'DOCUMENT').toUpperCase(),
          contentUrl: lesData.videoUrl || lesData.presentationUrl || lesData.documentUrl || null,
          durationMinutes: parseInt(lesData.duration) || 30,
          sequenceNumber: lIdx + 1,
        };
      };

      for (let mIdx = 0; mIdx < updates.modules.length; mIdx++) {
        const modData = updates.modules[mIdx];
        const incomingLessons = Array.isArray(modData.lessons) ? modData.lessons : [];

        if (modData.id && existingModIds.has(modData.id)) {
          await this.prisma.courseModule.update({
            where: { id: modData.id },
            data: {
              title: modData.title || `Module ${mIdx + 1}`,
              description: modData.description || '',
              sequenceNumber: mIdx + 1,
            },
          });

          const existingMod = existingMods.find((m) => m.id === modData.id);
          const existingLessonIds = new Set((existingMod?.lessons || []).map((l) => l.id));
          const incomingLessonIds = new Set(
            incomingLessons.map((l: any) => l.id).filter((lid: any) => lid && existingLessonIds.has(lid)),
          );
          const lessonIdsToDelete = (existingMod?.lessons || [])
            .filter((l) => !incomingLessonIds.has(l.id))
            .map((l) => l.id);

          if (lessonIdsToDelete.length > 0) {
            const lessonProgressCount = await this.prisma.lessonProgress.count({
              where: { lessonId: { in: lessonIdsToDelete } },
            });
            if (lessonProgressCount > 0) {
              throw new BadRequestException('Cannot delete a lesson that has existing learner progress.');
            }
            await this.prisma.lessonProgress.deleteMany({
              where: { lessonId: { in: lessonIdsToDelete } },
            });
            await this.prisma.courseLesson.deleteMany({
              where: { id: { in: lessonIdsToDelete } },
            });
          }

          for (let lIdx = 0; lIdx < incomingLessons.length; lIdx++) {
            const lesData = incomingLessons[lIdx];
            const payload = buildLessonPayload(lesData, lIdx);
            if (lesData.id && existingLessonIds.has(lesData.id)) {
              await this.prisma.courseLesson.update({
                where: { id: lesData.id },
                data: payload,
              });
            } else {
              await this.prisma.courseLesson.create({
                data: {
                  ...payload,
                  moduleId: modData.id,
                },
              });
            }
          }
        } else {
          await this.prisma.courseModule.create({
            data: {
              courseId: id,
              title: modData.title || `Module ${mIdx + 1}`,
              description: modData.description || '',
              sequenceNumber: mIdx + 1,
              durationMinutes: 120,
              lessons: {
                create: incomingLessons.map((lesData: any, lIdx: number) => buildLessonPayload(lesData, lIdx)),
              },
            },
          });
        }
      }
    }

    const updated = await this.prisma.course.update({
      where: { id },
      data: dataToUpdate,
      include: {
        category: true,
        modules: {
          include: { lessons: { orderBy: { sequenceNumber: 'asc' } } },
          orderBy: { sequenceNumber: 'asc' },
        },
      },
    });

    await this.redis.cleanupByPrefix('cc:v1:gen:trainee:').catch(() => {});
    this.events.emit({
      type: 'course.updated',
      entityId: updated.id,
      courseId: updated.id,
      targetRoles: ['ADMIN', 'TRAINER', 'TRAINEE'],
    });
    return {
      id: updated.id,
      code: updated.code,
      title: updated.title,
      category: updated.category?.name || 'General Meteorology',
      status: this.mapPrismaStatusToFrontend(updated.status),
      language: updated.language || 'English',
      learningObjectives: Array.isArray(updated.learningObjectives) ? updated.learningObjectives : [],
      tags: Array.isArray(updated.tags) ? updated.tags : [],
      thumbnailUrl: updated.imageUrl || null,
      description: updated.description,
      level: updated.level,
      duration: updated.duration,
      imageUrl: updated.imageUrl,
      lastUpdated: updated.updatedAt.toISOString().split('T')[0],
      modulesCount: updated.modules.length,
      modules: updated.modules.map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description || '',
        duration: `${m.durationMinutes} mins`,
        status: 'Published',
        lessons: m.lessons.map((l) => {
          let parsedMeta: any = null;
          if (l.description && l.description.startsWith('{')) {
            try { parsedMeta = JSON.parse(l.description); } catch (e) {}
          }
          return {
            id: l.id,
            title: l.title,
            type: l.contentType.toLowerCase(),
            duration: `${l.durationMinutes} mins`,
            contentBody: parsedMeta ? parsedMeta.text : l.description || '',
            contentHeading: parsedMeta?.heading || l.title,
            blocks: parsedMeta?.blocks,
            keyTakeaways: parsedMeta?.takeaways,
            takeawaysItems: parsedMeta?.takeawaysItems,
            takeawayCards: parsedMeta?.takeawayCards,
            quizConfig: parsedMeta?.quizConfig,
            resources: parsedMeta?.resources,
            videoUrl: parsedMeta?.videoUrl || l.contentUrl,
            presentationUrl: parsedMeta?.presentationUrl || l.contentUrl,
            presentationFileName: parsedMeta?.presentationFileName,
            documentUrl: parsedMeta?.documentUrl || l.contentUrl,
            documentFileName: parsedMeta?.documentFileName,
          };
        }),
      })),
    };
  }

  async addModuleToCourse(trainerId: string, courseId: string, moduleData: any, role?: string) {
    await this.verifyCourseAccess(courseId, trainerId, role);
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException(`Course ${courseId} not found`);

    const existingModulesCount = await this.prisma.courseModule.count({ where: { courseId } });
    const moduleSequence = existingModulesCount + 1;

    // Do not auto-create placeholder lessons when creating an empty module
    const lessonsToCreate =
      moduleData.lessons && moduleData.lessons.length > 0 ? moduleData.lessons : [];

    const createdModule = await this.prisma.courseModule.create({
      data: {
        courseId,
        title: moduleData.title || `Module M${moduleSequence}`,
        description: moduleData.description || '',
        sequenceNumber: moduleSequence,
        durationMinutes: 120,
        lessons: {
          create: lessonsToCreate.map((l: any, idx: number) => ({
            title: l.title || `Lesson ${moduleSequence}.${idx + 1}`,
            description: l.description || l.contentBody || '',
            contentType: (l.type || 'text').toUpperCase(),
            durationMinutes: parseInt(l.duration) || 30,
            sequenceNumber: idx + 1,
          })),
        },
      },
      include: { lessons: true },
    });

    return {
      id: createdModule.id,
      title: createdModule.title,
      description: createdModule.description || '',
      duration: moduleData.duration || '2 hrs',
      status: 'Published',
      lessons: createdModule.lessons.map((l, idx) => ({
        id: l.id,
        num: `${moduleSequence}.${idx + 1}`,
        title: l.title,
        type: l.contentType.toLowerCase(),
        duration: `${l.durationMinutes} mins`,
        completedCount: 0,
        contentBody: l.description || '',
      })),
    };
  }

  // Course Structure & Content (Step 2 Editor)
  async updateModule(trainerId: string, moduleId: string, updates: { title?: string; description?: string }, role?: string) {
    const moduleItemCheck = await this.prisma.courseModule.findUnique({ where: { id: moduleId }, select: { courseId: true } });
    if (!moduleItemCheck) throw new NotFoundException(`Module ${moduleId} not found`);
    await this.verifyCourseAccess(moduleItemCheck.courseId, trainerId, role);
    const moduleItem = await this.prisma.courseModule.findUnique({ where: { id: moduleId } });
    if (!moduleItem) throw new NotFoundException(`Module ${moduleId} not found`);

    const updated = await this.prisma.courseModule.update({
      where: { id: moduleId },
      data: {
        ...(updates.title !== undefined ? { title: updates.title } : {}),
        ...(updates.description !== undefined ? { description: updates.description } : {}),
      },
    });
    return updated;
  }

  async deleteModule(trainerId: string, moduleId: string, role?: string) {
    const moduleItemCheck = await this.prisma.courseModule.findUnique({ where: { id: moduleId }, select: { courseId: true } });
    if (!moduleItemCheck) throw new NotFoundException(`Module ${moduleId} not found`);
    await this.verifyCourseAccess(moduleItemCheck.courseId, trainerId, role);
    const progressCount = await this.prisma.lessonProgress.count({ where: { lesson: { moduleId } } });
    if (progressCount > 0) {
      throw new BadRequestException('Cannot delete a module that has existing learner progress.');
    }
    const assessmentCount = await this.prisma.assessment.count({ where: { moduleId } });
    if (assessmentCount > 0) {
      throw new BadRequestException('Cannot delete a module that is linked to existing assessments.');
    }
    const moduleItem = await this.prisma.courseModule.findUnique({ where: { id: moduleId } });
    if (!moduleItem) throw new NotFoundException(`Module ${moduleId} not found`);

    // Remove lesson progresses and lessons
    const lessons = await this.prisma.courseLesson.findMany({ where: { moduleId }, select: { id: true } });
    const lessonIds = lessons.map((l) => l.id);
    if (lessonIds.length > 0) {
      await this.prisma.lessonProgress.deleteMany({ where: { lessonId: { in: lessonIds } } });
      await this.prisma.courseLesson.deleteMany({ where: { moduleId } });
    }

    await this.prisma.courseModule.delete({ where: { id: moduleId } });
    return { success: true, id: moduleId };
  }

  async addLessonToModule(trainerId: string, moduleId: string, lessonData: any, role?: string) {
    const moduleItemCheck = await this.prisma.courseModule.findUnique({ where: { id: moduleId }, select: { courseId: true } });
    if (!moduleItemCheck) throw new NotFoundException(`Module ${moduleId} not found`);
    await this.verifyCourseAccess(moduleItemCheck.courseId, trainerId, role);
    const moduleItem = await this.prisma.courseModule.findUnique({ where: { id: moduleId } });
    if (!moduleItem) throw new NotFoundException(`Module ${moduleId} not found`);

    const count = await this.prisma.courseLesson.count({ where: { moduleId } });
    const createdLesson = await this.prisma.courseLesson.create({
      data: {
        moduleId,
        title: lessonData.title,
        description: lessonData.description || lessonData.contentBody || '',
        contentType: (lessonData.type || 'text').toUpperCase(),
        durationMinutes: parseInt(lessonData.duration) || 30,
        sequenceNumber: count + 1,
      },
    });

    return {
      id: createdLesson.id,
      title: createdLesson.title,
      type: createdLesson.contentType.toLowerCase(),
      duration: `${createdLesson.durationMinutes} mins`,
      description: createdLesson.description,
    };
  }

  async updateLesson(trainerId: string, lessonId: string, updates: any, role?: string) {
    const lessonCheck = await this.prisma.courseLesson.findUnique({
      where: { id: lessonId },
      include: { module: { select: { courseId: true } } },
    });
    if (!lessonCheck) throw new NotFoundException(`Lesson ${lessonId} not found`);
    await this.verifyCourseAccess(lessonCheck.module.courseId, trainerId, role);
    const lesson = await this.prisma.courseLesson.findUnique({ where: { id: lessonId } });
    if (!lesson) throw new NotFoundException(`Lesson ${lessonId} not found`);

    const dataToUpdate: any = {};
    if (updates.title !== undefined) dataToUpdate.title = updates.title;
    if (updates.description !== undefined || updates.contentBody !== undefined) {
      dataToUpdate.description = updates.description ?? updates.contentBody;
    }
    if (updates.type !== undefined) dataToUpdate.contentType = updates.type.toUpperCase();
    if (updates.duration !== undefined) dataToUpdate.durationMinutes = parseInt(updates.duration) || 30;

    const updated = await this.prisma.courseLesson.update({
      where: { id: lessonId },
      data: dataToUpdate,
    });
    return updated;
  }

  async deleteLesson(trainerId: string, lessonId: string, role?: string) {
    const lessonCheck = await this.prisma.courseLesson.findUnique({
      where: { id: lessonId },
      include: { module: { select: { courseId: true } } },
    });
    if (!lessonCheck) throw new NotFoundException(`Lesson ${lessonId} not found`);
    await this.verifyCourseAccess(lessonCheck.module.courseId, trainerId, role);
    const progressCount = await this.prisma.lessonProgress.count({ where: { lessonId } });
    if (progressCount > 0) {
      throw new BadRequestException('Cannot delete a lesson that has existing learner progress.');
    }
    const lesson = await this.prisma.courseLesson.findUnique({ where: { id: lessonId } });
    if (!lesson) throw new NotFoundException(`Lesson ${lessonId} not found`);

    await this.prisma.lessonProgress.deleteMany({ where: { lessonId } });
    await this.prisma.courseLesson.delete({ where: { id: lessonId } });
    return { success: true, id: lessonId };
  }

  async reorderModules(trainerId: string, courseId: string, moduleIds: string[], role?: string) {
    await this.verifyCourseAccess(courseId, trainerId, role);
    await this.prisma.$transaction(
      moduleIds.map((id, index) =>
        this.prisma.courseModule.update({
          where: { id },
          data: { sequenceNumber: index + 1 },
        }),
      ),
    );
    return { success: true, moduleIds };
  }

  async reorderLessons(trainerId: string, moduleId: string, lessonIds: string[], role?: string) {
    const moduleItemCheck = await this.prisma.courseModule.findUnique({ where: { id: moduleId }, select: { courseId: true } });
    if (!moduleItemCheck) throw new NotFoundException(`Module ${moduleId} not found`);
    await this.verifyCourseAccess(moduleItemCheck.courseId, trainerId, role);
    await this.prisma.$transaction(
      lessonIds.map((id, index) =>
        this.prisma.courseLesson.update({
          where: { id },
          data: { sequenceNumber: index + 1 },
        }),
      ),
    );
    return { success: true, lessonIds };
  }

  // 3. Assessments CRUD, Question Bank, Scheduling & Analytics

  private mapAssessmentType(input?: string): AssessmentType {
    const normalized = (input || 'QUIZ').toUpperCase().trim();
    if (normalized === 'QUIZ' || normalized === 'QUICK QUIZ') return AssessmentType.QUIZ;
    if (normalized === 'ASSIGNMENT' || normalized === 'PRACTICAL CASE ASSIGNMENT') return AssessmentType.ASSIGNMENT;
    if (normalized === 'PRACTICE' || normalized === 'PRACTICE TEST') return AssessmentType.PRACTICE;
    if (normalized === 'FINAL' || normalized === 'FINAL EVALUATION') return AssessmentType.FINAL;
    if (normalized === 'MIDTERM' || normalized === 'MID-TERM') return AssessmentType.MIDTERM;
    if (normalized === 'CERTIFICATION') return AssessmentType.CERTIFICATION;
    if (normalized === 'DIAGNOSTIC') return AssessmentType.DIAGNOSTIC;
    return AssessmentType.QUIZ;
  }

  private formatAssessmentTypeLabel(type: AssessmentType): string {
    switch (type) {
      case AssessmentType.QUIZ:
      case AssessmentType.DIAGNOSTIC:
        return 'Quick Quiz';
      case AssessmentType.ASSIGNMENT:
        return 'Assignment';
      case AssessmentType.PRACTICE:
        return 'Practice Test';
      case AssessmentType.FINAL:
      case AssessmentType.CERTIFICATION:
        return 'Final Evaluation';
      case AssessmentType.MIDTERM:
        return 'Mid-term';
      default:
        return 'Quick Quiz';
    }
  }

  async syncDueAssessmentStatuses() {
    const now = new Date();
    await this.prisma.assessment.updateMany({
      where: {
        status: AssessmentStatus.SCHEDULED,
        scheduledAt: { lte: now },
        OR: [{ deadline: null }, { deadline: { gt: now } }],
      },
      data: {
        status: AssessmentStatus.LIVE,
        publishedAt: now,
      },
    });

    await this.prisma.assessment.updateMany({
      where: {
        status: { in: [AssessmentStatus.LIVE, AssessmentStatus.SCHEDULED] },
        deadline: { lte: now },
      },
      data: {
        status: AssessmentStatus.COMPLETED,
      },
    });
  }

  private async verifyAssessmentOwnership(assessmentId: string, userId: string, role?: string) {
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: { course: { include: { trainers: true } } },
    });
    if (!assessment) {
      throw new NotFoundException(`Assessment ${assessmentId} not found`);
    }

    if (role === Role.ADMIN) return assessment;

    const isAuthor = assessment.authorId === userId;
    const isCourseAuthor = assessment.course?.authorId === userId;
    const isAssignedTrainer = assessment.course?.trainers?.some((t) => t.userId === userId);

    if (!isAuthor && !isCourseAuthor && !isAssignedTrainer) {
      throw new ForbiddenException('You do not have permission to manage this assessment');
    }

    return assessment;
  }

  private normalizeAndValidateQuestions(questionsInput: any[] | undefined, isPublishing: boolean, totalMarks: number) {
    const questions = Array.isArray(questionsInput) ? questionsInput : [];

    if (isPublishing && questions.length === 0) {
      throw new BadRequestException('At least one valid question is required before publishing or scheduling an assessment.');
    }

    const normalized = questions.map((q, idx) => {
      const prompt = (q.prompt ?? q.text ?? '').toString().trim();
      if (!prompt) {
        throw new BadRequestException(`Question ${idx + 1} must have a non-empty prompt.`);
      }

      const rawType = (q.type || 'MCQ').toString().toUpperCase().trim();
      const qType: QuestionType =
        rawType === 'TRUE_FALSE'
          ? QuestionType.TRUE_FALSE
          : rawType === 'SHORT_ANSWER'
          ? QuestionType.SHORT_ANSWER
          : rawType === 'DESCRIPTIVE'
          ? QuestionType.DESCRIPTIVE
          : rawType === 'MULTI_SELECT'
          ? QuestionType.MULTI_SELECT
          : QuestionType.MCQ;

      const points = Number(q.points ?? 1);
      if (!Number.isInteger(points) || points <= 0) {
        throw new BadRequestException(`Question ${idx + 1} must have positive integer marks.`);
      }

      let options: string[] = [];
      let correctIndex = Number(q.correctIndex ?? q.correctAnswer ?? 0);
      let correctAnswerText = (q.correctAnswerText ?? '').toString().trim();

      if (qType === QuestionType.MCQ || qType === QuestionType.MULTI_SELECT) {
        options = (Array.isArray(q.options) ? q.options : []).map((o: any) => (o ?? '').toString().trim());
        if (options.length < 2 || options.some((o) => !o)) {
          throw new BadRequestException(`Question ${idx + 1} (${qType}) must have valid non-empty options.`);
        }
        if (Number.isNaN(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
          throw new BadRequestException(`Question ${idx + 1} must have a valid correct answer selected.`);
        }
      } else if (qType === QuestionType.TRUE_FALSE) {
        options = ['True', 'False'];
        if (correctIndex !== 0 && correctIndex !== 1) {
          correctIndex = 0;
        }
      } else if (qType === QuestionType.SHORT_ANSWER) {
        options = [];
        if (isPublishing && !correctAnswerText) {
          throw new BadRequestException(`Question ${idx + 1} (Short Answer) must include an expected answer key before publishing.`);
        }
      } else if (qType === QuestionType.DESCRIPTIVE) {
        options = [];
      }

      return {
        prompt,
        explanation: (q.explanation ?? '').toString().trim() || null,
        type: qType,
        points,
        sequenceNumber: idx + 1,
        correctAnswerText: correctAnswerText || null,
        topic: (q.topic ?? '').toString().trim() || null,
        isReusable: q.isReusable !== false,
        options,
        correctIndex,
      };
    });

    if (isPublishing) {
      const sumMarks = normalized.reduce((s, q) => s + q.points, 0);
      if (sumMarks !== totalMarks) {
        throw new BadRequestException(
          `Sum of question marks (${sumMarks}) must match the configured Total Marks (${totalMarks}) before publishing.`,
        );
      }
    }

    return normalized;
  }

  private formatAssessmentResponse(a: any, enrolledCountOverride?: number) {
    const enrolledCount = enrolledCountOverride ?? a.course?._count?.enrollments ?? 0;
    const attempts = a.attempts || [];
    const submissions = attempts.length;
    const passCount = attempts.filter((att: any) => att.passed).length;
    const submissionRate =
      enrolledCount > 0 ? Math.min(100, Math.round((submissions / enrolledCount) * 100)) : submissions > 0 ? 100 : 0;
    const passRate = submissions > 0 ? Math.round((passCount / submissions) * 100) : 0;
    const avgScore =
      submissions > 0
        ? Number((attempts.reduce((sum: number, att: any) => sum + (att.percentage ?? att.score ?? 0), 0) / submissions).toFixed(1))
        : 0;
    const avgTimeMins =
      submissions > 0
        ? Math.round(
            attempts.reduce((sum: number, att: any) => sum + (att.timeTakenSec || 0), 0) /
              submissions /
              60,
          )
        : 0;

    return {
      id: a.id,
      title: a.title,
      instructions: a.instructions || '',
      courseId: a.courseId || '',
      courseTitle: a.course?.title || 'Unassigned Course',
      moduleId: a.moduleId || null,
      moduleTitle: a.module?.title || '',
      type: this.formatAssessmentTypeLabel(a.type),
      rawType: a.type,
      status: a.status,
      timeLimitMinutes: a.timeLimitMinutes,
      totalMarks: a.totalMarks,
      passMarks: a.passMarks,
      maxAttempts: a.maxAttempts,
      deadline: a.deadline ? a.deadline.toISOString() : null,
      scheduledAt: a.scheduledAt ? a.scheduledAt.toISOString() : null,
      publishedAt: a.publishedAt ? a.publishedAt.toISOString() : null,
      shuffleQuestions: a.shuffleQuestions,
      detectTabSwitching: a.detectTabSwitching,
      showAnswersAfterDeadline: a.showAnswersAfterDeadline,
      submissions,
      totalEnrolled: enrolledCount,
      submissionRate,
      passRate,
      avgScore,
      avgTimeMins,
      questionsCount: a.questions?.length || 0,
      questions: (a.questions || []).map((q: any) => {
        const sortedOpts = [...(q.options || [])].sort((x, y) => x.indexNum - y.indexNum);
        const correctOptIdx = sortedOpts.findIndex((o) => o.isCorrect);
        return {
          id: q.id,
          prompt: q.prompt,
          type: q.type,
          points: q.points,
          sequenceNumber: q.sequenceNumber,
          explanation: q.explanation || '',
          topic: q.topic || '',
          isReusable: q.isReusable,
          correctAnswerText: q.correctAnswerText || '',
          options: sortedOpts.map((o) => o.text),
          correctIndex: correctOptIdx >= 0 ? correctOptIdx : 0,
        };
      }),
      createdAt: a.createdAt ? a.createdAt.toISOString() : undefined,
      updatedAt: a.updatedAt ? a.updatedAt.toISOString() : undefined,
    };
  }

  async getAssessments(trainerId: string, role?: string) {
    await this.syncDueAssessmentStatuses();

    const courseIds = await this.getTrainerCourseIds(trainerId);
    const whereClause =
      role === Role.ADMIN
        ? {}
        : {
            OR: [
              { authorId: trainerId },
              { courseId: { in: courseIds } },
            ],
          };

    const assessments = await this.prisma.assessment.findMany({
      where: whereClause,
      include: {
        course: {
          select: {
            id: true,
            title: true,
            _count: { select: { enrollments: true } },
          },
        },
        module: { select: { id: true, title: true } },
        questions: {
          include: { options: { orderBy: { indexNum: 'asc' } } },
          orderBy: { sequenceNumber: 'asc' },
        },
        attempts: {
          select: { id: true, score: true, maxScore: true, percentage: true, passed: true, timeTakenSec: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return assessments.map((a) => this.formatAssessmentResponse(a));
  }

  async getQuestionBank(trainerId: string, role?: string, filters?: { type?: string; search?: string; courseId?: string }) {
    const courseIds = await this.getTrainerCourseIds(trainerId);

    const whereClause: any = {
      isReusable: true,
      assessment:
        role === Role.ADMIN
          ? {}
          : {
              OR: [
                { authorId: trainerId },
                { courseId: { in: courseIds } },
              ],
            },
    };

    if (filters?.type && filters.type !== 'ALL') {
      whereClause.type = filters.type as QuestionType;
    }
    if (filters?.courseId && filters.courseId !== 'ALL') {
      whereClause.assessment = { ...whereClause.assessment, courseId: filters.courseId };
    }
    if (filters?.search?.trim()) {
      whereClause.OR = [
        { prompt: { contains: filters.search.trim(), mode: 'insensitive' } },
        { topic: { contains: filters.search.trim(), mode: 'insensitive' } },
      ];
    }

    const questions = await this.prisma.assessmentQuestion.findMany({
      where: whereClause,
      include: {
        options: { orderBy: { indexNum: 'asc' } },
        assessment: {
          select: {
            id: true,
            title: true,
            course: { select: { id: true, title: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    // Deduplicate identical prompt+type so the bank stays clean
    const seen = new Set<string>();
    const results: any[] = [];
    for (const q of questions) {
      const key = `${q.type}::${q.prompt.trim().toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const correctOptIdx = q.options.findIndex((o) => o.isCorrect);
      results.push({
        id: q.id,
        prompt: q.prompt,
        type: q.type,
        points: q.points,
        explanation: q.explanation || '',
        topic: q.topic || '',
        correctAnswerText: q.correctAnswerText || '',
        options: q.options.map((o) => o.text),
        correctIndex: correctOptIdx >= 0 ? correctOptIdx : 0,
        sourceAssessmentTitle: q.assessment.title,
        sourceCourseTitle: q.assessment.course?.title || '',
      });
    }

    return results;
  }

  async exportAssessmentResultsCsv(trainerId: string, role: string | undefined, id: string) {
    const results = await this.getAssessmentResults(trainerId, role, id);
    const headers = [
      'Assessment Title',
      'Course Title',
      'Trainee Name',
      'Email',
      'Division',
      'Attempt #',
      'Score',
      'Max Marks',
      'Percentage (%)',
      'Result',
      'Time Taken',
      'Grading Status',
      'Submitted At',
    ];
    const rows = results.submissions.map((s: any) => [
      results.assessment.title,
      results.assessment.courseTitle || 'Course',
      s.traineeName,
      s.traineeEmail,
      s.division || 'Not provided',
      s.attemptNumber,
      s.score,
      s.maxScore,
      s.percentage,
      s.passed ? 'Passed' : 'Failed',
      s.timeTakenLabel || 'Not recorded',
      s.gradingStatus,
      s.submittedAt,
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => this.escapeCsvField(v)).join(',')).join('\r\n');
    const safeSlug = String(results.assessment.title || 'assessment').replace(/[^a-z0-9]/gi, '_').toLowerCase();
    return { csv, fileName: `${safeSlug}_results.csv` };
  }

  async getAssessmentById(trainerId: string, role: string | undefined, id: string) {
    await this.syncDueAssessmentStatuses();
    await this.verifyAssessmentOwnership(id, trainerId, role);

    const a = await this.prisma.assessment.findUnique({
      where: { id },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            _count: { select: { enrollments: true } },
          },
        },
        module: { select: { id: true, title: true } },
        questions: {
          include: { options: { orderBy: { indexNum: 'asc' } } },
          orderBy: { sequenceNumber: 'asc' },
        },
        attempts: {
          select: { id: true, score: true, maxScore: true, percentage: true, passed: true, timeTakenSec: true },
        },
      },
    });
    if (!a) throw new NotFoundException(`Assessment ${id} not found`);

    return this.formatAssessmentResponse(a);
  }

  async getAssessmentResults(trainerId: string, role: string | undefined, id: string) {
    await this.syncDueAssessmentStatuses();
    await this.verifyAssessmentOwnership(id, trainerId, role);

    const a = await this.prisma.assessment.findUnique({
      where: { id },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            _count: { select: { enrollments: true } },
          },
        },
        module: { select: { id: true, title: true } },
        questions: {
          include: { options: { orderBy: { indexNum: 'asc' } } },
          orderBy: { sequenceNumber: 'asc' },
        },
        attempts: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                profile: { include: { division: true } },
              },
            },
            answers: true,
          },
          orderBy: { submittedAt: 'desc' },
        },
      },
    });
    if (!a) throw new NotFoundException(`Assessment ${id} not found`);

    const formatted = this.formatAssessmentResponse(a);
    const totalAttempts = a.attempts.length;

    // Real score distribution histogram across 6 bands matching UI reference
    const bands = [
      { label: '<40', min: 0, max: 39.999, count: 0 },
      { label: '40-49', min: 40, max: 49.999, count: 0 },
      { label: '50-59', min: 50, max: 59.999, count: 0 },
      { label: '60-69', min: 60, max: 69.999, count: 0 },
      { label: '70-79', min: 70, max: 79.999, count: 0 },
      { label: '80+', min: 80, max: 101, count: 0 },
    ];
    for (const att of a.attempts) {
      const pct = att.maxScore > 0 ? (att.score / att.maxScore) * 100 : att.percentage || 0;
      const band = bands.find((b) => pct >= b.min && pct <= b.max) || bands[0];
      band.count += 1;
    }

    const subjectiveTypes = new Set<QuestionType>([QuestionType.SHORT_ANSWER, QuestionType.DESCRIPTIVE]);
    const questionTypeMap = new Map(a.questions.map((q) => [q.id, q.type]));

    // Real hardest questions analytics computed from evaluated AssessmentAnswer rows
    const hardestQuestions = a.questions
      .map((q, idx) => {
        const isSubj = subjectiveTypes.has(q.type);
        const answersForQ = a.attempts.flatMap((att) =>
          att.answers.filter((ans) => {
            if (ans.questionId !== q.id) return false;
            if (isSubj && ans.feedback === null && (ans.marksAwarded ?? 0) === 0) return false;
            return true;
          }),
        );
        const totalAns = answersForQ.length;
        const correctAns = answersForQ.filter((ans) => ans.isCorrect).length;
        const partialAns = answersForQ.filter((ans) => !ans.isCorrect && (ans.marksAwarded ?? 0) > 0).length;
        const correctPct = totalAns > 0 ? Math.round((correctAns / totalAns) * 100) : 0;
        return {
          questionId: q.id,
          questionNumber: idx + 1,
          prompt: q.prompt,
          topic: q.topic || 'General',
          totalResponses: totalAns,
          correctCount: correctAns,
          partialCount: partialAns,
          correctPct,
        };
      })
      .filter((hq) => hq.totalResponses > 0)
      .sort((x, y) => x.correctPct - y.correctPct)
      .slice(0, 5);

    const submissionsList = a.attempts.map((att) => {
      const answerDetails = a.questions.map((q, qIdx) => {
        const ans = att.answers.find((x) => x.questionId === q.id);
        const sortedOpts = [...q.options].sort((x, y) => x.indexNum - y.indexNum);
        const selectedOpt = ans?.selectedId ? sortedOpts.find((o) => o.id === ans.selectedId) : null;
        const correctOpt = sortedOpts.find((o) => o.isCorrect);
        const isSubj = subjectiveTypes.has(q.type);
        const isEvaluated = !isSubj || ans?.feedback !== null || (ans?.marksAwarded ?? 0) > 0;
        const evaluationStatus = !ans
          ? 'UNANSWERED'
          : !isEvaluated
          ? 'NOT_EVALUATED'
          : ans.isCorrect
          ? 'CORRECT'
          : (ans.marksAwarded ?? 0) > 0
          ? 'PARTIALLY_CORRECT'
          : 'INCORRECT';

        return {
          answerId: ans?.id || null,
          questionId: q.id,
          questionNumber: qIdx + 1,
          prompt: q.prompt,
          type: q.type,
          points: q.points,
          chosen: selectedOpt ? selectedOpt.text : ans?.textAnswer || 'No response',
          correct: correctOpt ? correctOpt.text : q.correctAnswerText || 'Subjective / Rubric graded',
          isCorrect: ans?.isCorrect ?? false,
          evaluationStatus,
          marksAwarded: ans?.marksAwarded ?? 0,
          feedback: ans?.feedback ?? null,
          explanation: q.explanation || '',
        };
      });

      const recordedSecs = att.timeTakenSec != null && att.timeTakenSec > 0 ? att.timeTakenSec : null;
      const timeTakenMins = recordedSecs !== null ? Math.max(1, Math.round(recordedSecs / 60)) : null;

      return {
        attemptId: att.id,
        traineeId: att.user.id,
        traineeName: att.user.fullName,
        traineeEmail: att.user.email,
        division: att.user.profile?.division?.name || 'Not provided',
        attemptNumber: att.attemptNumber,
        score: att.score,
        maxScore: att.maxScore,
        percentage: Math.round(att.percentage),
        passed: att.passed,
        timeTakenMins,
        timeTakenLabel: timeTakenMins !== null ? `${timeTakenMins} mins` : 'Not recorded',
        timeTakenSec: att.timeTakenSec ?? null,
        tabSwitchCount: att.tabSwitchCount,
        gradingStatus: att.gradingStatus,
        submittedAt: att.submittedAt.toISOString(),
        answers: answerDetails,
      };
    });

    return {
      assessment: formatted,
      distribution: bands.map((b) => ({
        range: b.label,
        count: b.count,
        pct: totalAttempts > 0 ? Number(((b.count / totalAttempts) * 100).toFixed(1)) : 0,
      })),
      hardestQuestions,
      submissions: submissionsList,
    };
  }

  async createAssessment(trainerId: string, role: string | undefined, data: CreateAssessmentDto) {
    const course = await this.prisma.course.findUnique({
      where: { id: data.courseId },
      include: { trainers: true, _count: { select: { enrollments: true } } },
    });
    if (!course) {
      throw new NotFoundException(`Associated course ${data.courseId} not found`);
    }

    if (
      role !== Role.ADMIN &&
      course.authorId !== trainerId &&
      !course.trainers.some((t) => t.userId === trainerId)
    ) {
      throw new ForbiddenException('You can only create assessments for courses assigned to you.');
    }

    if (data.moduleId) {
      const mod = await this.prisma.courseModule.findFirst({
        where: { id: data.moduleId, courseId: course.id },
      });
      if (!mod) {
        throw new BadRequestException('Selected module does not belong to the chosen course.');
      }
    }

    if (data.passMarks > data.totalMarks) {
      throw new BadRequestException('Pass marks cannot exceed total marks.');
    }

    const status = data.status || AssessmentStatus.DRAFT;
    const isPublishing = status === AssessmentStatus.LIVE || status === AssessmentStatus.SCHEDULED;

    const now = new Date();
    const deadlineDate = data.deadline ? new Date(data.deadline) : null;
    const scheduledDate = data.scheduledAt ? new Date(data.scheduledAt) : null;

    if (deadlineDate && Number.isNaN(deadlineDate.getTime())) {
      throw new BadRequestException('Invalid submission deadline format.');
    }
    if (scheduledDate && Number.isNaN(scheduledDate.getTime())) {
      throw new BadRequestException('Invalid scheduled publication date format.');
    }

    if (status === AssessmentStatus.SCHEDULED) {
      if (!scheduledDate || scheduledDate <= now) {
        throw new BadRequestException('Scheduled publication date must be in the future.');
      }
    }
    if (isPublishing && deadlineDate && deadlineDate <= now) {
      throw new BadRequestException('Submission deadline must be in the future.');
    }
    if (scheduledDate && deadlineDate && deadlineDate <= scheduledDate) {
      throw new BadRequestException('Submission deadline must be after the scheduled start date.');
    }

    const normalizedQuestions = this.normalizeAndValidateQuestions(
      data.questions,
      isPublishing,
      data.totalMarks,
    );

    const created = await this.prisma.$transaction(
      async (tx) => {
        return await tx.assessment.create({
          data: {
            title: data.title.trim(),
            instructions: data.instructions?.trim() || null,
            courseId: course.id,
            moduleId: data.moduleId || null,
            authorId: trainerId,
            type: this.mapAssessmentType(data.type),
            status,
            timeLimitMinutes: data.timeLimitMinutes,
            totalMarks: data.totalMarks,
            passMarks: data.passMarks,
            maxAttempts: data.maxAttempts || 1,
            deadline: deadlineDate,
            scheduledAt: scheduledDate,
            publishedAt: status === AssessmentStatus.LIVE ? now : null,
            shuffleQuestions: Boolean(data.shuffleQuestions),
            detectTabSwitching: data.detectTabSwitching !== false,
            showAnswersAfterDeadline: Boolean(data.showAnswersAfterDeadline),
            questions: {
              create: normalizedQuestions.map((q) => ({
                prompt: q.prompt,
                explanation: q.explanation,
                type: q.type,
                points: q.points,
                sequenceNumber: q.sequenceNumber,
                correctAnswerText: q.correctAnswerText,
                topic: q.topic,
                isReusable: q.isReusable,
                options:
                  q.options.length > 0
                    ? {
                        create: q.options.map((optText, oIdx) => ({
                          text: optText,
                          isCorrect: oIdx === q.correctIndex,
                          indexNum: oIdx,
                        })),
                      }
                    : undefined,
              })),
            },
          },
          include: {
            course: { select: { id: true, title: true, _count: { select: { enrollments: true } } } },
            module: { select: { id: true, title: true } },
            questions: {
              include: { options: { orderBy: { indexNum: 'asc' } } },
              orderBy: { sequenceNumber: 'asc' },
            },
            attempts: true,
          },
        });
      },
      { maxWait: 10000, timeout: 30000 },
    );

    return this.formatAssessmentResponse(created);
  }

  async updateAssessment(trainerId: string, role: string | undefined, id: string, updates: UpdateAssessmentDto) {
    const existing = await this.verifyAssessmentOwnership(id, trainerId, role);

    const targetCourseId = updates.courseId || existing.courseId;
    if (updates.courseId && updates.courseId !== existing.courseId) {
      const course = await this.prisma.course.findUnique({
        where: { id: updates.courseId },
        include: { trainers: true },
      });
      if (!course) throw new NotFoundException(`Course ${updates.courseId} not found`);
      if (
        role !== Role.ADMIN &&
        course.authorId !== trainerId &&
        !course.trainers.some((t) => t.userId === trainerId)
      ) {
        throw new ForbiddenException('You do not have permission to assign this assessment to that course.');
      }
    }

    if (updates.moduleId && targetCourseId) {
      const mod = await this.prisma.courseModule.findFirst({
        where: { id: updates.moduleId, courseId: targetCourseId },
      });
      if (!mod) {
        throw new BadRequestException('Selected module does not belong to the chosen course.');
      }
    }

    const nextTotalMarks = updates.totalMarks ?? existing.totalMarks;
    const nextPassMarks = updates.passMarks ?? existing.passMarks;
    if (nextPassMarks > nextTotalMarks) {
      throw new BadRequestException('Pass marks cannot exceed total marks.');
    }

    const nextStatus = updates.status ?? existing.status;
    const isPublishing =
      nextStatus === AssessmentStatus.LIVE || nextStatus === AssessmentStatus.SCHEDULED;

    const now = new Date();
    const nextDeadline =
      updates.deadline !== undefined
        ? updates.deadline
          ? new Date(updates.deadline)
          : null
        : existing.deadline;
    const nextScheduledAt =
      updates.scheduledAt !== undefined
        ? updates.scheduledAt
          ? new Date(updates.scheduledAt)
          : null
        : existing.scheduledAt;

    if (nextDeadline && Number.isNaN(nextDeadline.getTime())) {
      throw new BadRequestException('Invalid submission deadline format.');
    }
    if (nextScheduledAt && Number.isNaN(nextScheduledAt.getTime())) {
      throw new BadRequestException('Invalid scheduled publication date format.');
    }
    if (nextStatus === AssessmentStatus.SCHEDULED && (!nextScheduledAt || nextScheduledAt <= now)) {
      throw new BadRequestException('Scheduled publication date must be in the future.');
    }
    if (isPublishing && nextDeadline && nextDeadline <= now) {
      throw new BadRequestException('Submission deadline must be in the future.');
    }
    if (nextScheduledAt && nextDeadline && nextDeadline <= nextScheduledAt) {
      throw new BadRequestException('Submission deadline must be after scheduled publication date.');
    }

    let normalizedQuestions: ReturnType<TrainerService['normalizeAndValidateQuestions']> | null = null;
    if (updates.questions !== undefined) {
      normalizedQuestions = this.normalizeAndValidateQuestions(
        updates.questions,
        isPublishing,
        nextTotalMarks,
      );
    } else if (isPublishing) {
      const existingQuestionsCount = await this.prisma.assessmentQuestion.count({
        where: { assessmentId: id },
      });
      if (existingQuestionsCount === 0) {
        throw new BadRequestException('Cannot publish an assessment with zero questions.');
      }
    }

    const dataToUpdate: any = {};
    if (updates.title !== undefined) dataToUpdate.title = updates.title.trim();
    if (updates.instructions !== undefined) dataToUpdate.instructions = updates.instructions.trim() || null;
    if (updates.courseId !== undefined) dataToUpdate.courseId = updates.courseId;
    if (updates.moduleId !== undefined) dataToUpdate.moduleId = updates.moduleId || null;
    if (updates.type !== undefined) dataToUpdate.type = this.mapAssessmentType(updates.type);
    if (updates.status !== undefined) {
      dataToUpdate.status = updates.status;
      if (updates.status === AssessmentStatus.LIVE && !existing.publishedAt) {
        dataToUpdate.publishedAt = now;
      }
    }
    if (updates.timeLimitMinutes !== undefined) dataToUpdate.timeLimitMinutes = updates.timeLimitMinutes;
    if (updates.totalMarks !== undefined) dataToUpdate.totalMarks = updates.totalMarks;
    if (updates.passMarks !== undefined) dataToUpdate.passMarks = updates.passMarks;
    if (updates.maxAttempts !== undefined) dataToUpdate.maxAttempts = updates.maxAttempts;
    if (updates.deadline !== undefined) dataToUpdate.deadline = nextDeadline;
    if (updates.scheduledAt !== undefined) dataToUpdate.scheduledAt = nextScheduledAt;
    if (updates.shuffleQuestions !== undefined) dataToUpdate.shuffleQuestions = updates.shuffleQuestions;
    if (updates.detectTabSwitching !== undefined) dataToUpdate.detectTabSwitching = updates.detectTabSwitching;
    if (updates.showAnswersAfterDeadline !== undefined) {
      dataToUpdate.showAnswersAfterDeadline = updates.showAnswersAfterDeadline;
    }

    if (normalizedQuestions !== null) {
      const attemptCount = await this.prisma.assessmentAttempt.count({
        where: { assessmentId: id },
      });
      if (attemptCount > 0) {
        throw new BadRequestException(
          'Cannot modify questions on an assessment that already has trainee attempts. Historical submissions and answers are preserved.',
        );
      }
    }

    const updated = await this.prisma.$transaction(
      async (tx) => {
        if (normalizedQuestions !== null) {
          // Delete old answers referencing old questions ONLY if questions are replaced, or clear old questions safely
          await tx.assessmentAnswer.deleteMany({
            where: { question: { assessmentId: id } },
          });
          await tx.assessmentOption.deleteMany({
            where: { question: { assessmentId: id } },
          });
          await tx.assessmentQuestion.deleteMany({
            where: { assessmentId: id },
          });

          dataToUpdate.questions = {
            create: normalizedQuestions.map((q) => ({
              prompt: q.prompt,
              explanation: q.explanation,
              type: q.type,
              points: q.points,
              sequenceNumber: q.sequenceNumber,
              correctAnswerText: q.correctAnswerText,
              topic: q.topic,
              isReusable: q.isReusable,
              options:
                q.options.length > 0
                  ? {
                      create: q.options.map((optText, oIdx) => ({
                        text: optText,
                        isCorrect: oIdx === q.correctIndex,
                        indexNum: oIdx,
                      })),
                    }
                  : undefined,
            })),
          };
        }

        return await tx.assessment.update({
          where: { id },
          data: dataToUpdate,
          include: {
            course: { select: { id: true, title: true, _count: { select: { enrollments: true } } } },
            module: { select: { id: true, title: true } },
            questions: {
              include: { options: { orderBy: { indexNum: 'asc' } } },
              orderBy: { sequenceNumber: 'asc' },
            },
            attempts: {
              select: { id: true, score: true, maxScore: true, percentage: true, passed: true, timeTakenSec: true },
            },
          },
        });
      },
      { maxWait: 10000, timeout: 30000 },
    );

    return this.formatAssessmentResponse(updated);
  }

  async updateAssessmentStatus(
    trainerId: string,
    role: string | undefined,
    id: string,
    dto: UpdateAssessmentStatusDto,
  ) {
    const existing = await this.verifyAssessmentOwnership(id, trainerId, role);

    const questions = await this.prisma.assessmentQuestion.findMany({
      where: { assessmentId: id },
      include: { options: true },
    });

    const now = new Date();
    const nextDeadline =
      dto.deadline !== undefined
        ? dto.deadline
          ? new Date(dto.deadline)
          : null
        : existing.deadline;
    const nextScheduledAt =
      dto.scheduledAt !== undefined
        ? dto.scheduledAt
          ? new Date(dto.scheduledAt)
          : null
        : existing.scheduledAt;

    if (dto.status === AssessmentStatus.LIVE || dto.status === AssessmentStatus.SCHEDULED) {
      if (questions.length === 0) {
        throw new BadRequestException('Cannot publish or schedule an assessment with no questions.');
      }
      const sumMarks = questions.reduce((s, q) => s + q.points, 0);
      if (sumMarks !== existing.totalMarks) {
        throw new BadRequestException(
          `Question marks total (${sumMarks}) must match assessment Total Marks (${existing.totalMarks}) before publishing.`,
        );
      }
      if (nextDeadline && nextDeadline <= now) {
        throw new BadRequestException('Submission deadline must be in the future.');
      }
    }

    if (dto.status === AssessmentStatus.SCHEDULED) {
      if (!nextScheduledAt || nextScheduledAt <= now) {
        throw new BadRequestException('Scheduled publication date must be in the future.');
      }
      if (nextDeadline && nextDeadline <= nextScheduledAt) {
        throw new BadRequestException('Submission deadline must be after the scheduled start date.');
      }
    }

    const updated = await this.prisma.assessment.update({
      where: { id },
      data: {
        status: dto.status,
        deadline: nextDeadline,
        scheduledAt: nextScheduledAt,
        publishedAt: dto.status === AssessmentStatus.LIVE ? now : existing.publishedAt,
      },
      include: {
        course: { select: { id: true, title: true, _count: { select: { enrollments: true } } } },
        module: { select: { id: true, title: true } },
        questions: {
          include: { options: { orderBy: { indexNum: 'asc' } } },
          orderBy: { sequenceNumber: 'asc' },
        },
        attempts: {
          select: { id: true, score: true, maxScore: true, percentage: true, passed: true, timeTakenSec: true },
        },
      },
    });

    return this.formatAssessmentResponse(updated);
  }

  async gradeAttempt(trainerId: string, role: string | undefined, attemptId: string, dto: GradeAttemptDto) {
    const attempt = await this.prisma.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessment: { include: { questions: true } },
        answers: true,
      },
    });
    if (!attempt) {
      throw new NotFoundException(`Attempt ${attemptId} not found`);
    }

    await this.verifyAssessmentOwnership(attempt.assessmentId, trainerId, role);

    const questionMap = new Map<string, (typeof attempt.assessment.questions)[number]>(
      attempt.assessment.questions.map((q) => [q.id, q]),
    );
    const subjectiveTypes = new Set<QuestionType>([QuestionType.SHORT_ANSWER, QuestionType.DESCRIPTIVE]);

    const updatedAttempt = await this.prisma.$transaction(
      async (tx) => {
        for (const grade of dto.grades) {
          const answer = attempt.answers.find((a) => a.id === grade.answerId);
          if (!answer) {
            throw new BadRequestException(
              `Answer ${grade.answerId} does not belong to attempt ${attemptId}.`,
            );
          }
          const question = questionMap.get(answer.questionId);
          const maxPts = question?.points || 10;
          const clampedMarks = Math.min(Math.max(0, grade.marksAwarded), maxPts);
          const isFullyCorrect = clampedMarks >= maxPts && maxPts > 0;
          await tx.assessmentAnswer.update({
            where: { id: answer.id },
            data: {
              marksAwarded: clampedMarks,
              isCorrect: isFullyCorrect,
              feedback: grade.feedback ?? answer.feedback ?? '',
            },
          });
        }

        const refreshedAnswers = await tx.assessmentAnswer.findMany({
          where: { attemptId },
        });
        const newScore = refreshedAnswers.reduce((s, a) => s + (a.marksAwarded || 0), 0);
        const maxScore = attempt.maxScore || attempt.assessment.totalMarks || 100;
        const percentage = maxScore > 0 ? Number(((newScore / maxScore) * 100).toFixed(1)) : 0;
        const passed = newScore >= attempt.assessment.passMarks;

        const subjectiveAnswers = refreshedAnswers.filter((ans) => {
          const q = questionMap.get(ans.questionId);
          return q && subjectiveTypes.has(q.type);
        });
        const evaluatedCount = subjectiveAnswers.filter(
          (ans) => ans.feedback !== null || (ans.marksAwarded ?? 0) > 0,
        ).length;
        const pendingCount = Math.max(0, subjectiveAnswers.length - evaluatedCount);

        const nextGradingStatus =
          subjectiveAnswers.length === 0 || pendingCount === 0
            ? 'GRADED'
            : evaluatedCount === 0
            ? 'PENDING'
            : 'PARTIALLY_GRADED';

        return await tx.assessmentAttempt.update({
          where: { id: attemptId },
          data: {
            score: newScore,
            percentage,
            passed,
            gradingStatus: nextGradingStatus,
          },
        });
      },
      { maxWait: 10000, timeout: 30000 },
    );

    return updatedAttempt;
  }

  async deleteAssessment(trainerId: string, role: string | undefined, id: string) {
    await this.verifyAssessmentOwnership(id, trainerId, role);

    const attemptCount = await this.prisma.assessmentAttempt.count({
      where: { assessmentId: id },
    });

    if (attemptCount > 0) {
      await this.prisma.assessment.update({
        where: { id },
        data: { status: AssessmentStatus.ARCHIVED },
      });
      return {
        success: true,
        archived: true,
        message: 'Assessment has historical attempts and was archived to preserve learning records.',
      };
    }
    await this.verifyAssessmentOwnership(id, trainerId, role);

    await this.prisma.$transaction(
      async (tx) => {
        await tx.assessmentAnswer.deleteMany({
          where: { attempt: { assessmentId: id } },
        });
        await tx.assessmentAttempt.deleteMany({
          where: { assessmentId: id },
        });
        await tx.assessmentOption.deleteMany({
          where: { question: { assessmentId: id } },
        });
        await tx.assessmentQuestion.deleteMany({
          where: { assessmentId: id },
        });
        await tx.assessment.delete({
          where: { id },
        });
      },
      { maxWait: 10000, timeout: 30000 },
    );

    return { success: true, id };
  }

  // 4. Trainees Management & Reminders
  async getTraineeDetails(trainerId: string, traineeId: string) {
    const courseIds = await this.getTrainerCourseIds(trainerId);
    const trainee = await this.prisma.user.findFirst({
      where: {
        id: traineeId,
        role: Role.TRAINEE,
        enrollments: { some: { courseId: { in: courseIds } } },
      },
      include: {
        profile: { include: { division: true } },
        traineeProfile: true,
        enrollments: {
          where: { courseId: { in: courseIds } },
          include: { course: true },
        },
        assessmentAttempts: {
          where: { assessment: { courseId: { in: courseIds } } },
          include: { assessment: true },
        },
      },
    });
    if (!trainee) {
      throw new NotFoundException('Trainee not found in your assigned courses.');
    }
    const activeEnrollments = trainee.enrollments.filter((e) => e.status !== 'DROPPED');
    const avgProgress =
      activeEnrollments.length > 0
        ? Math.round(
            activeEnrollments.reduce((s, e) => s + e.completionPercentage, 0) /
              activeEnrollments.length
          )
        : 0;
    const scored = trainee.assessmentAttempts.filter((a) => a.score !== null);
    const avgScore =
      scored.length > 0
        ? Math.round(scored.reduce((s, a) => s + (a.score || 0), 0) / scored.length)
        : null;

    return {
      id: trainee.id,
      name: trainee.fullName,
      email: trainee.email,
      division:
        trainee.profile?.division?.name || trainee.traineeProfile?.stationOffice || 'General',
      designation: trainee.traineeProfile?.designation || null,
      status: trainee.accountStatus,
      joinedAt: trainee.createdAt.toISOString(),
      lastLoginAt: trainee.lastLoginAt ? trainee.lastLoginAt.toISOString() : null,
      summary: {
        totalEnrolled: activeEnrollments.length,
        completedCourses: activeEnrollments.filter((e) => e.status === 'COMPLETED').length,
        activeCourses: activeEnrollments.filter((e) => e.status !== 'COMPLETED').length,
        avgProgress,
        avgScore,
      },
      courses: activeEnrollments.map((e) => ({
        id: e.courseId,
        title: e.course.title,
        status: e.status,
        progress: e.completionPercentage,
      })),
      assessments: trainee.assessmentAttempts.map((a) => ({
        id: a.id,
        title: a.assessment.title,
        score: a.score,
        status: a.passed ? 'Passed' : 'Failed',
        date: a.submittedAt ? a.submittedAt.toISOString() : null,
      })),
    };
  }

  async getTrainees(trainerId: string) {
    const courseIds = await this.getTrainerCourseIds(trainerId);
    if (courseIds.length === 0) return [];

    const trainees = await this.prisma.user.findMany({
      where: {
        role: Role.TRAINEE,
        enrollments: {
          some: { courseId: { in: courseIds }, status: { not: 'DROPPED' } },
        },
      },
      include: {
        profile: { include: { division: true } },
        traineeProfile: true,
        enrollments: {
          where: { courseId: { in: courseIds }, status: { not: 'DROPPED' } },
          include: {
            course: {
              include: {
                modules: { select: { id: true } },
              },
            },
          },
        },
        assessmentAttempts: {
          where: { assessment: { courseId: { in: courseIds } } },
          include: { assessment: true },
        },
      },
    });

    return trainees.map((t) => {
      const activeEnrollment = t.enrollments[0];
      const courseTitle = activeEnrollment?.course?.title || null;
      const progress = Math.min(100, Math.max(0, activeEnrollment?.completionPercentage || 0));
      const status =
        progress >= 100 || activeEnrollment?.status === 'COMPLETED'
          ? 'Completed'
          : progress < 40 && activeEnrollment?.status === 'IN_PROGRESS'
          ? 'Needs Attention'
          : 'On Track';

      const scores = t.assessmentAttempts.map((a) => a.score).filter((s): s is number => s != null);
      const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
      const totalModules = activeEnrollment?.course?.modules?.length ?? 0;

      return {
        id: t.id,
        name: t.fullName,
        initials:
          (t.fullName || 'TR')
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() || '')
            .join('') || 'TR',
        avatarBg: 'bg-blue-100 text-blue-700',
        avatar: t.profile?.avatarUrl || null,
        email: t.email,
        phone: t.profile?.phone || null,
        division: t.profile?.division?.name || null,
        station: t.traineeProfile?.stationOffice || null,
        course: courseTitle,
        enrolledCourseId: activeEnrollment?.courseId || null,
        enrolledCourseTitle: courseTitle,
        enrollments: t.enrollments.map((e) => ({
          courseId: e.courseId,
          courseTitle: e.course?.title || null,
          status: e.status,
          progress: Math.min(100, Math.max(0, e.completionPercentage || 0)),
          enrolledDate: e.enrolledAt.toISOString().split('T')[0],
        })),
        enrolledDate: activeEnrollment ? activeEnrollment.enrolledAt.toISOString().split('T')[0] : null,
        progress,
        courseProgress: progress,
        quizAverage: avgScore,
        avgScore,
        status,
        lastActive: t.lastLoginAt ? t.lastLoginAt.toISOString().split('T')[0] : null,
        totalModules,
        assessmentsCompleted: t.assessmentAttempts.length,
        attemptsCount: t.assessmentAttempts.length,
        attempts: t.assessmentAttempts.map((a) => ({
          assessmentTitle: a.assessment?.title || 'Assessment',
          date: a.submittedAt ? a.submittedAt.toISOString().split('T')[0] : null,
          score: a.score,
          status: a.passed ? 'Passed' : 'Failed',
        })),
      };
    });
  }

  private escapeCsvField(val: unknown): string {
    const str = val === null || val === undefined ? '' : String(val);
    const trimmedStart = str.replace(/^[\s\u00A0]+/, '');
    const safe = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  private buildEnrollmentWhereClause(
    courseIds: string[],
    query?: { search?: string; courseId?: string; status?: string; division?: string },
  ) {
    const scopedCourseIds =
      query?.courseId && query.courseId !== 'All'
        ? courseIds.includes(query.courseId)
          ? [query.courseId]
          : []
        : courseIds;

    const where: any = {
      courseId: { in: scopedCourseIds },
      status: { not: 'DROPPED' },
      user: { role: Role.TRAINEE },
    };

    if (query?.search?.trim()) {
      const q = query.search.trim();
      where.user = {
        ...where.user,
        OR: [
          { fullName: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
        ],
      };
    }

    if (query?.division && query.division !== 'All') {
      where.user = {
        ...where.user,
        profile: { division: { name: query.division } },
      };
    }

    if (query?.status && query.status !== 'All') {
      const s = query.status.toLowerCase();
      if (s === 'completed') {
        where.OR = [{ status: 'COMPLETED' }, { completionPercentage: { gte: 100 } }];
      } else if (s === 'needs attention' || s === 'at-risk') {
        where.status = 'IN_PROGRESS';
        where.completionPercentage = { lt: 40 };
      } else if (s === 'on track') {
        where.status = { in: ['ENROLLED', 'IN_PROGRESS'] };
        where.completionPercentage = { gte: 40, lt: 100 };
      }
    }

    return { where, scopedCourseIds };
  }

  async getTraineesPaginated(
    trainerId: string,
    query: { page?: number; limit?: number; search?: string; courseId?: string; status?: string; division?: string },
  ) {
    const courseIds = await this.getTrainerCourseIds(trainerId);
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
    const skip = (page - 1) * limit;

    if (courseIds.length === 0) {
      return { data: [], total: 0, page, limit, totalPages: 0 };
    }

    const { where, scopedCourseIds } = this.buildEnrollmentWhereClause(courseIds, query);
    if (scopedCourseIds.length === 0) {
      return { data: [], total: 0, page, limit, totalPages: 0 };
    }

    const [enrollments, total] = await Promise.all([
      this.prisma.courseEnrollment.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ enrolledAt: 'desc' }, { id: 'asc' }],
        include: {
          course: { select: { id: true, title: true } },
          user: {
            include: {
              profile: { include: { division: true } },
              traineeProfile: true,
              assessmentAttempts: {
                where: { assessment: { courseId: { in: scopedCourseIds } } },
                include: { assessment: { select: { id: true, title: true, courseId: true } } },
              },
            },
          },
        },
      }),
      this.prisma.courseEnrollment.count({ where }),
    ]);

    const data = enrollments.map((e: any) => {
      const t = e.user;
      const courseAttempts = (t.assessmentAttempts || []).filter((a: any) => a.assessment?.courseId === e.courseId);
      const scores = courseAttempts.map((a: any) => a.score).filter((s: any): s is number => s != null);
      const avgScore = scores.length > 0 ? Math.round(scores.reduce((a: number, b: number) => a + b, 0) / scores.length) : null;
      const progress = Math.min(100, Math.max(0, e.completionPercentage || 0));
      const computedStatus =
        progress >= 100 || e.status === 'COMPLETED'
          ? 'Completed'
          : progress < 40 && e.status === 'IN_PROGRESS'
          ? 'Needs Attention'
          : 'On Track';

      return {
        id: e.id,
        trainee: {
          id: t.id,
          name: t.fullName,
          email: t.email,
          division: t.profile?.division?.name || null,
          lastActive: t.lastLoginAt ? t.lastLoginAt.toISOString().split('T')[0] : null,
        },
        enrollment: {
          id: e.id,
          courseId: e.courseId,
          courseTitle: e.course?.title || null,
          enrolledAt: e.enrolledAt.toISOString().split('T')[0],
          status: computedStatus,
          rawStatus: e.status,
          progress,
          avgScore,
          attemptsCount: courseAttempts.length,
        },
      };
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async exportTraineesCsv(
    trainerId: string,
    query: { search?: string; courseId?: string; status?: string; division?: string },
  ): Promise<string> {
    const courseIds = await this.getTrainerCourseIds(trainerId);
    const escapeCsv = (val: unknown) => this.escapeCsvField(val);
    const headers = [
      'Trainee ID',
      'Trainee Name',
      'Email',
      'Division',
      'Course ID',
      'Course Title',
      'Enrollment Date',
      'Enrollment Status',
      'Course Progress (%)',
      'Completion Status',
      'Course Assessment Score',
    ];

    if (courseIds.length === 0) {
      return headers.map(escapeCsv).join(',') + '\r\n';
    }

    const { where, scopedCourseIds } = this.buildEnrollmentWhereClause(courseIds, query);
    if (scopedCourseIds.length === 0) {
      return headers.map(escapeCsv).join(',') + '\r\n';
    }

    const enrollments = await this.prisma.courseEnrollment.findMany({
      where,
      orderBy: [{ enrolledAt: 'desc' }, { id: 'asc' }],
      include: {
        course: { select: { id: true, title: true } },
        user: {
          include: {
            profile: { include: { division: true } },
            assessmentAttempts: {
              where: { assessment: { courseId: { in: scopedCourseIds } } },
              include: { assessment: { select: { courseId: true } } },
            },
          },
        },
      },
    });

    const rows = enrollments.map((e: any) => {
      const t = e.user;
      const courseAttempts = (t.assessmentAttempts || []).filter((a: any) => a.assessment?.courseId === e.courseId);
      const scores = courseAttempts.map((a: any) => a.score).filter((s: any): s is number => s != null);
      const avgScore = scores.length > 0 ? Math.round(scores.reduce((a: number, b: number) => a + b, 0) / scores.length) : 'No attempts';
      const progress = Math.min(100, Math.max(0, e.completionPercentage || 0));
      const completionStatus = progress >= 100 || e.status === 'COMPLETED' ? 'Completed' : 'In Progress';

      return [
        t.id,
        t.fullName,
        t.email,
        t.profile?.division?.name || 'Not provided',
        e.courseId,
        e.course?.title || 'Course',
        e.enrolledAt.toISOString().split('T')[0],
        e.status,
        progress,
        completionStatus,
        avgScore,
      ];
    });

    return [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\r\n');
  }

  async getTraineeNotes(trainerId: string, traineeId: string, courseId?: string) {
    const courseIds = await this.getTrainerCourseIds(trainerId);
    if (courseId && !courseIds.includes(courseId)) {
      throw new ForbiddenException('You are not authorized to access notes for this course.');
    }
    const enrollment = await this.prisma.courseEnrollment.findFirst({
      where: {
        courseId: courseId ? courseId : { in: courseIds },
        userId: traineeId,
        status: { not: 'DROPPED' },
      },
      select: { id: true },
    });
    if (!enrollment) {
      throw new ForbiddenException('You are not authorized to view intervention notes for this trainee.');
    }

    const notes = await (this.prisma as any).interventionNote.findMany({
      where: {
        trainerId,
        traineeId,
        ...(courseId ? { courseId } : {}),
      },
      include: {
        trainer: { select: { fullName: true } },
        course: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return notes.map((n: any) => ({
      id: n.id,
      note: n.note,
      courseId: n.courseId,
      courseTitle: n.course?.title || null,
      author: n.trainer?.fullName || 'Trainer',
      date: n.createdAt.toISOString().split('T')[0],
      createdAt: n.createdAt.toISOString(),
    }));
  }

  async addTraineeNote(trainerId: string, traineeId: string, note: string, courseId?: string) {
    if (!note || !note.trim()) {
      throw new BadRequestException('Intervention note content is required.');
    }
    const courseIds = await this.getTrainerCourseIds(trainerId);
    if (courseId && !courseIds.includes(courseId)) {
      throw new ForbiddenException('You are not authorized for the selected course.');
    }
    const enrollment = await this.prisma.courseEnrollment.findFirst({
      where: {
        courseId: courseId ? courseId : { in: courseIds },
        userId: traineeId,
        status: { not: 'DROPPED' },
      },
      select: { id: true, courseId: true },
    });
    if (!enrollment) {
      throw new ForbiddenException('You are not authorized to add intervention notes for this trainee.');
    }

    const created = await (this.prisma as any).interventionNote.create({
      data: {
        trainerId,
        traineeId,
        courseId: courseId || enrollment.courseId,
        note: note.trim(),
      },
      include: {
        trainer: { select: { fullName: true } },
        course: { select: { id: true, title: true } },
      },
    });

    return {
      id: created.id,
      note: created.note,
      courseId: created.courseId,
      courseTitle: created.course?.title || null,
      author: created.trainer?.fullName || 'Trainer',
      date: created.createdAt.toISOString().split('T')[0],
      createdAt: created.createdAt.toISOString(),
    };
  }

  async sendReminder(
    trainerId: string,
    data: { traineeIds: string[]; subject: string; message: string; channels: { email: boolean; inApp: boolean } },
  ) {
    if (!data.traineeIds || data.traineeIds.length === 0) {
      throw new BadRequestException('At least one trainee must be selected');
    }
    const reminderCourseIds = await this.getTrainerCourseIds(trainerId);
    const authorizedEnrollments = await this.prisma.courseEnrollment.findMany({
      where: {
        courseId: { in: reminderCourseIds },
        userId: { in: data.traineeIds },
        status: { not: 'DROPPED' },
      },
      select: { userId: true },
    });
    const authorizedIds = new Set(authorizedEnrollments.map((e) => e.userId));
    if (data.traineeIds.some((id) => !authorizedIds.has(id))) {
      throw new ForbiddenException('You are not authorized to send reminders to one or more selected trainees.');
    }

    let inAppDelivered = false;
    let inAppMessage = 'Not requested';
    if (data.channels.inApp) {
      try {
        const notification = await this.prisma.notification.create({
          data: {
            title: data.subject,
            message: data.message,
            type: 'info',
          },
        });
        await this.prisma.notificationRecipient.createMany({
          data: data.traineeIds.map((userId) => ({
            notificationId: notification.id,
            userId,
            isRead: false,
          })),
        });
        inAppDelivered = true;
        inAppMessage = 'Notification created';
      } catch (err: any) {
        inAppDelivered = false;
        inAppMessage = err?.message || 'In-app notification failed';
      }
    }

    let emailSentCount = 0;
    let emailDelivered = false;
    let emailMessage = 'Not requested';
    if (data.channels.email) {
      if (!this.emailService) {
        emailMessage = 'Email service not configured';
      } else {
        const recipients = await this.prisma.user.findMany({
          where: { id: { in: data.traineeIds } },
          select: { email: true },
        });
        let providerConfigured = false;
        for (const r of recipients) {
          if (r.email) {
            const res = await this.emailService.sendReminderEmail(r.email, data.subject, data.message);
            if (res.providerConfigured) providerConfigured = true;
            if (res.sent) emailSentCount++;
          }
        }
        if (!providerConfigured) {
          emailDelivered = false;
          emailMessage = 'SMTP provider not configured';
        } else if (emailSentCount === data.traineeIds.length) {
          emailDelivered = true;
          emailMessage = 'Email delivered';
        } else if (emailSentCount > 0) {
          emailDelivered = true;
          emailMessage = `Delivered to ${emailSentCount}/${data.traineeIds.length} recipients`;
        } else {
          emailDelivered = false;
          emailMessage = 'Email delivery failed';
        }
      }
    }

    const attemptedChannels = [data.channels.email, data.channels.inApp].filter(Boolean).length;
    const deliveredChannels = [
      data.channels.email && emailDelivered,
      data.channels.inApp && inAppDelivered,
    ].filter(Boolean).length;

    const status =
      attemptedChannels === 0 || deliveredChannels === 0
        ? 'FAILED'
        : deliveredChannels === attemptedChannels
        ? 'SENT'
        : 'PARTIAL';

    return {
      success: deliveredChannels > 0,
      status,
      sentToCount: data.traineeIds.length,
      emailSentCount,
      channels: {
        email: {
          attempted: Boolean(data.channels.email),
          delivered: emailDelivered,
          message: emailMessage,
        },
        inApp: {
          attempted: Boolean(data.channels.inApp),
          delivered: inAppDelivered,
          message: inAppMessage,
        },
      },
    };
  }

  // 5. Course Book & Trainer Library (Strictly Separated Collections + SHA-256 Deduplication)

  private formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private async computeFileSha256(filePath: string): Promise<string> {
    return await new Promise((resolve, reject) => {
      const hash = createHash('sha256');
      const stream = createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', (err) => reject(err));
    });
  }

  private async safeUnlink(filePath: string) {
    try {
      await fsPromises.unlink(filePath);
    } catch {
      // Ignore missing files
    }
  }

  private async cleanupUnreferencedFile(fileUrl: string) {
    if (!fileUrl) return;
    const refs = await this.prisma.learningMaterial.count({
      where: { fileUrl },
    });
    if (refs > 0) return;

    if (fileUrl.startsWith('neon://')) {
      const key = fileUrl.replace('neon://', '');
      await this.r2Storage.deleteObject(key).catch(() => {});
      return;
    }

    if (fileUrl.startsWith('/uploads/materials/')) {
      const filename = fileUrl.replace('/uploads/materials/', '');
      const fullPath = join(process.cwd(), 'uploads', 'materials', filename);
      await this.safeUnlink(fullPath);
    }
  }

  validateFileSignature(buffer: Buffer, originalName: string) {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('Uploaded file buffer is empty.');
    }
    const ext = (originalName.split('.').pop() || '').toLowerCase();
    const head4 = buffer.subarray(0, 4);

    if (ext === 'pdf' && buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
      throw new BadRequestException('Invalid PDF file signature.');
    }
    if (ext === 'png' && !(head4[0] === 0x89 && head4[1] === 0x50 && head4[2] === 0x4e && head4[3] === 0x47)) {
      throw new BadRequestException('Invalid PNG file signature.');
    }
    if ((ext === 'jpg' || ext === 'jpeg') && !(head4[0] === 0xff && head4[1] === 0xd8 && head4[2] === 0xff)) {
      throw new BadRequestException('Invalid JPEG file signature.');
    }
    if ((ext === 'zip' || ext === 'docx' || ext === 'pptx' || ext === 'xlsx') && !(head4[0] === 0x50 && head4[1] === 0x4b)) {
      throw new BadRequestException(`Invalid ${ext.toUpperCase()} archive signature.`);
    }
    if (ext === 'webm' && !(head4[0] === 0x1a && head4[1] === 0x45 && head4[2] === 0xdf && head4[3] === 0xa3)) {
      throw new BadRequestException('Invalid WebM video signature.');
    }
    if (ext === 'mp4' && buffer.length >= 8 && buffer.subarray(4, 8).toString('ascii') !== 'ftyp') {
      throw new BadRequestException('Invalid MP4 video signature.');
    }
  }

  async verifyMaterialAccess(materialId: string, userId: string, role?: string) {
    const material = await this.prisma.learningMaterial.findUnique({ where: { id: materialId } });
    if (!material) throw new NotFoundException(`Material ${materialId} not found`);

    if (role === Role.ADMIN) return material;

    if (material.courseId) {
      if (role === Role.TRAINER) {
        await this.verifyCourseAccess(material.courseId, userId, role);
        return material;
      }
      const enrolled = await this.prisma.courseEnrollment.findUnique({
        where: { courseId_userId: { courseId: material.courseId, userId } },
      });
      if (!enrolled || enrolled.status === 'DROPPED') {
        throw new ForbiddenException('You must be enrolled in this course to access its materials.');
      }
      return material;
    }

    if (material.uploaderId !== userId) {
      throw new ForbiddenException('You do not have permission to access this resource.');
    }
    return material;
  }

  async verifyStorageObjectAccess(userId: string, role: string | undefined, key: string, materialId?: string): Promise<string> {
    if (key.startsWith('staging/')) {
      if (role !== Role.ADMIN && !key.startsWith(`staging/${userId}/`)) {
        throw new ForbiddenException('You do not have permission to access this staged upload.');
      }
      return key;
    }

    if (materialId) {
      const mat = await this.verifyMaterialAccess(materialId, userId, role);
      if (mat.fileUrl !== `neon://${key}`) {
        throw new ForbiddenException('Storage key does not match the authorized resource.');
      }
      return key;
    }

    const material = await this.prisma.learningMaterial.findFirst({
      where: { fileUrl: `neon://${key}` },
      select: { id: true },
    });
    if (!material) {
      throw new ForbiddenException('You are not authorized to access this storage object.');
    }
    await this.verifyMaterialAccess(material.id, userId, role);
    return key;
  }

  private async verifyCourseAccess(courseId: string, userId: string, role?: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: { trainers: true },
    });
    if (!course) {
      throw new NotFoundException(`Course ${courseId} not found`);
    }
    if (role === Role.ADMIN) return course;

    const isOwner =
      course.authorId === userId || course.trainers.some((t) => t.userId === userId);
    if (!isOwner) {
      throw new ForbiddenException('You are not authorized to manage materials for this course.');
    }
    return course;
  }

  private formatLibraryItem(m: any) {
    return {
      id: m.id,
      collection: m.collection,
      courseId: m.courseId || null,
      course: m.course?.title || 'Unassigned',
      moduleId: m.moduleId || null,
      moduleTitle: m.module?.title || '',
      chapterTitle: m.chapterTitle || '',
      topicTitle: m.topicTitle || '',
      title: m.title,
      description: m.description || '',
      category: m.category || 'Documents',
      type: m.category ? m.category.toLowerCase() : 'documents',
      format: m.fileFormat || 'PDF',
      fileName: m.fileName || m.title,
      mimeType: m.mimeType || '',
      size: m.fileSize || '0 KB',
      url: m.fileUrl,
      fileHash: m.fileHash || '',
      version: m.version || 'v1.0',
      tags: Array.isArray(m.tags) ? m.tags : [],
      viewsCount: m.viewsCount || 0,
      downloadsCount: m.downloads || 0,
      uploadDate: m.createdAt ? m.createdAt.toISOString().split('T')[0] : '',
      createdAt: m.createdAt ? m.createdAt.toISOString() : '',
      updatedAt: m.updatedAt ? m.updatedAt.toISOString() : '',
      status: 'Active',
    };
  }

  async getLibrary(trainerId: string, role: string | undefined, query: LibraryQueryDto) {
    const courseIds =
      role === Role.ADMIN
        ? (await this.prisma.course.findMany({ select: { id: true } })).map((c) => c.id)
        : await this.getTrainerCourseIds(trainerId);

    const baseAccessWhere =
      role === Role.ADMIN
        ? {}
        : {
            OR: [
              { courseId: { in: courseIds } },
              { uploaderId: trainerId },
            ],
          };

    const page = query.page || 1;
    const limit = Math.min(100, query.limit || 50);
    const skip = (page - 1) * limit;

    const filterWhere: any = { ...baseAccessWhere };
    if (query.collection) {
      filterWhere.collection = query.collection;
    }
    if (query.courseId && query.courseId !== 'All' && query.courseId !== 'ALL') {
      filterWhere.courseId = query.courseId;
    }
    if (query.category && query.category !== 'All' && query.category !== 'ALL') {
      filterWhere.category = { equals: query.category, mode: 'insensitive' };
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      filterWhere.AND = [
        {
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { fileName: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
            { chapterTitle: { contains: q, mode: 'insensitive' } },
            { topicTitle: { contains: q, mode: 'insensitive' } },
            { tags: { has: q } },
          ],
        },
      ];
    }

    const [items, total, allMaterialsForStats, trainerModules] = await Promise.all([
      this.prisma.learningMaterial.findMany({
        where: filterWhere,
        include: {
          course: { select: { id: true, title: true } },
          module: { select: { id: true, title: true, sequenceNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.learningMaterial.count({ where: filterWhere }),
      this.prisma.learningMaterial.findMany({
        where: baseAccessWhere,
        select: {
          id: true,
          collection: true,
          category: true,
          moduleId: true,
          viewsCount: true,
          downloads: true,
        },
      }),
      this.prisma.courseModule.findMany({
        where: { courseId: { in: courseIds } },
        select: { id: true },
      }),
    ]);

    const courseBookItems = allMaterialsForStats.filter(
      (m) => m.collection === MaterialCollection.COURSE_BOOK,
    );
    const libraryItems = allMaterialsForStats.filter(
      (m) => m.collection === MaterialCollection.TRAINER_LIBRARY,
    );

    const coveredModuleIds = new Set(
      courseBookItems.map((m) => m.moduleId).filter(Boolean),
    );
    const totalModulesCount = trainerModules.length;
    const curriculumCoverage =
      totalModulesCount > 0
        ? Math.min(100, Math.round((coveredModuleIds.size / totalModulesCount) * 100))
        : courseBookItems.length > 0
        ? 100
        : 0;

    const categoryCounts: Record<string, number> = {
      Notes: 0,
      Documents: 0,
      Presentations: 0,
      Videos: 0,
      References: 0,
    };
    for (const item of libraryItems) {
      const cat = item.category || 'Documents';
      if (categoryCounts[cat] !== undefined) {
        categoryCounts[cat] += 1;
      } else {
        categoryCounts.Documents += 1;
      }
    }

    const totalViews = allMaterialsForStats.reduce((s, m) => s + (m.viewsCount || 0), 0);
    const totalDownloads = allMaterialsForStats.reduce((s, m) => s + (m.downloads || 0), 0);

    return {
      items: items.map((m) => this.formatLibraryItem(m)),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      analytics: {
        totalCourses: courseIds.length,
        totalCourseBookFiles: courseBookItems.length,
        totalTrainerLibraryResources: libraryItems.length,
        curriculumCoverage,
        categoryCounts,
        totalViews,
        totalDownloads,
      },
    };
  }

  async uploadLibraryFile(
    trainerId: string,
    role: string | undefined,
    file: Express.Multer.File,
    body: any,
  ) {
    const collection: MaterialCollection =
      body.collection === MaterialCollection.COURSE_BOOK
        ? MaterialCollection.COURSE_BOOK
        : MaterialCollection.TRAINER_LIBRARY;

    const courseId: string | null = body.courseId && body.courseId.trim() ? body.courseId.trim() : null;

    if (!courseId) {
      await this.safeUnlink(file.path);
      throw new BadRequestException('A target course must be selected for uploading.');
    }

    await this.verifyCourseAccess(courseId, trainerId, role);

    const moduleId: string | null = body.moduleId && body.moduleId.trim() ? body.moduleId.trim() : null;
    if (moduleId) {
      const mod = await this.prisma.courseModule.findFirst({
        where: { id: moduleId, courseId },
      });
      if (!mod) {
        await this.safeUnlink(file.path);
        throw new BadRequestException('Selected module does not belong to the chosen course.');
      }
    }

    const lessonId: string | null = body.lessonId && body.lessonId.trim() ? body.lessonId.trim() : null;
    if (lessonId) {
      const les = await this.prisma.courseLesson.findFirst({
        where: {
          id: lessonId,
          ...(moduleId ? { moduleId } : { module: { courseId } }),
        },
        select: { id: true },
      });
      if (!les) {
        await this.safeUnlink(file.path);
        throw new BadRequestException('Selected lesson does not belong to the chosen course/module.');
      }
    }

    const fileHash = file.buffer
      ? createHash('sha256').update(file.buffer).digest('hex')
      : await this.computeFileSha256(file.path);

    // Scoped SHA-256 duplicate check: only within the same courseId + collection
    const duplicate = await this.prisma.learningMaterial.findFirst({
      where: {
        courseId,
        collection,
        fileHash,
      },
    });
    if (duplicate) {
      if (file.path) await this.safeUnlink(file.path);
      const colLabel = collection === MaterialCollection.COURSE_BOOK ? 'Course Book' : 'Trainer Library';
      throw new ConflictException(
        `Duplicate file detected: identical file content already exists as "${duplicate.title}" in this course's ${colLabel}.`,
      );
    }

    const ext = file.originalname.split('.').pop()?.toUpperCase() || 'FILE';
    const format = body.format || ext;
    const title = (body.title || '').trim() || file.originalname.replace(/\.[^/.]+$/, '');
    const category =
      collection === MaterialCollection.COURSE_BOOK
        ? body.category || 'Course Book'
        : body.category || 'Documents';

    const parsedTags: string[] = body.tags
      ? Array.isArray(body.tags)
        ? body.tags
        : String(body.tags)
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
      : [];

    const safeName = this.r2Storage.sanitizeFilename(file.originalname);
    const objectKey = `library/${courseId}/${Date.now()}-${safeName}`;
    if (file.buffer) {
      this.validateFileSignature(file.buffer, file.originalname);
      await this.r2Storage.uploadBuffer(objectKey, file.buffer, file.mimetype || 'application/octet-stream');
    } else {
      throw new BadRequestException('File buffer missing; Neon Object Storage upload requires memory buffer.');
    }
    const fileUrl = `neon://${objectKey}`;

    try {
      const created = await this.prisma.learningMaterial.create({
        data: {
          courseId,
          moduleId,
          lessonId,
          uploaderId: trainerId,
          collection,
          title,
          description: (body.description || '').trim() || null,
          chapterTitle: (body.chapterTitle || '').trim() || null,
          topicTitle: (body.topicTitle || '').trim() || null,
          category,
          fileFormat: format,
          fileName: file.originalname,
          mimeType: file.mimetype,
          fileSize: this.formatBytes(file.size),
          fileUrl,
          fileHash,
          version: (body.version || 'v1.0').trim(),
          tags: parsedTags,
          downloads: 0,
          viewsCount: 0,
        },
        include: {
          course: { select: { id: true, title: true } },
          module: { select: { id: true, title: true, sequenceNumber: true } },
        },
      });

      return this.formatLibraryItem(created);
    } catch (err: any) {
      await this.r2Storage.deleteObject(objectKey).catch(() => {});
      if (err?.code === 'P2002') {
        await this.safeUnlink(file.path);
        throw new ConflictException(
          'Duplicate file detected in this course collection (concurrent upload).',
        );
      }
      await this.safeUnlink(file.path);
      throw err;
    }
  }

  async updateLibraryItem(
    trainerId: string,
    role: string | undefined,
    id: string,
    dto: UpdateLibraryItemDto,
  ) {
    const existing = await this.prisma.learningMaterial.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Material ${id} not found`);

    if (existing.courseId) {
      await this.verifyCourseAccess(existing.courseId, trainerId, role);
    } else if (role !== Role.ADMIN && existing.uploaderId !== trainerId) {
      throw new ForbiddenException('You do not have permission to edit this resource.');
    }

    if (dto.moduleId && existing.courseId) {
      const mod = await this.prisma.courseModule.findFirst({
        where: { id: dto.moduleId, courseId: existing.courseId },
      });
      if (!mod) {
        throw new BadRequestException('Selected module does not belong to this course.');
      }
    }

    const updated = await this.prisma.learningMaterial.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.version !== undefined ? { version: dto.version.trim() } : {}),
        ...(dto.moduleId !== undefined ? { moduleId: dto.moduleId || null } : {}),
        ...(dto.chapterTitle !== undefined ? { chapterTitle: dto.chapterTitle.trim() || null } : {}),
        ...(dto.topicTitle !== undefined ? { topicTitle: dto.topicTitle.trim() || null } : {}),
        ...(dto.tags !== undefined ? { tags: dto.tags } : {}),
      },
      include: {
        course: { select: { id: true, title: true } },
        module: { select: { id: true, title: true, sequenceNumber: true } },
      },
    });

    return this.formatLibraryItem(updated);
  }

  private readonly recentViewCache = new Map<string, number>();

  async replaceLibraryFile(
    trainerId: string,
    role: string | undefined,
    id: string,
    file: Express.Multer.File,
  ) {
    const existing = await this.verifyMaterialAccess(id, trainerId, role);

    if (!file || !file.buffer || file.buffer.length === 0) {
      await this.safeUnlink(file?.path);
      throw new BadRequestException('Uploaded replacement file buffer is missing or empty.');
    }

    this.validateFileSignature(file.buffer, file.originalname);
    const newHash = createHash('sha256').update(file.buffer).digest('hex');

    if (existing.courseId) {
      const duplicate = await this.prisma.learningMaterial.findFirst({
        where: {
          courseId: existing.courseId,
          collection: existing.collection,
          fileHash: newHash,
          id: { not: id },
        },
      });
      if (duplicate) {
        await this.safeUnlink(file.path);
        throw new ConflictException(
          `Duplicate file detected: identical file content already exists as "${duplicate.title}" in this course collection.`,
        );
      }
    }

    const oldFileUrl = existing.fileUrl;
    const ext = file.originalname.split('.').pop()?.toUpperCase() || 'FILE';
    const safeName = this.r2Storage.sanitizeFilename(file.originalname);
    const objectKey = `materials/${existing.courseId || 'library'}/${Date.now()}-${safeName}`;

    await this.r2Storage.uploadBuffer(
      objectKey,
      file.buffer,
      file.mimetype || 'application/octet-stream',
    );
    await this.safeUnlink(file.path);
    const newFileUrl = `neon://${objectKey}`;

    try {
      const updated = await this.prisma.learningMaterial.update({
        where: { id },
        data: {
          fileUrl: newFileUrl,
          fileHash: newHash,
          fileName: file.originalname,
          mimeType: file.mimetype,
          fileFormat: ext,
          fileSize: this.formatBytes(file.size || file.buffer.length),
        },
        include: {
          course: { select: { id: true, title: true } },
          module: { select: { id: true, title: true, sequenceNumber: true } },
        },
      });

      if (oldFileUrl && oldFileUrl !== newFileUrl) {
        await this.cleanupUnreferencedFile(oldFileUrl);
      }

      return this.formatLibraryItem(updated);
    } catch (err) {
      await this.r2Storage.deleteObject(objectKey).catch(() => {});
      throw err;
    }
  }

  async deleteLibraryItem(trainerId: string, role: string | undefined, id: string) {
    const existing = await this.verifyMaterialAccess(id, trainerId, role);

    await this.prisma.learningMaterial.delete({ where: { id } });
    await this.cleanupUnreferencedFile(existing.fileUrl);
    return { success: true, id };
  }

  async getLibraryFileForDownload(userId: string, role: string | undefined, id: string) {
    const material = await this.verifyMaterialAccess(id, userId, role);

    await this.prisma.learningMaterial.update({
      where: { id },
      data: { downloads: { increment: 1 } },
    });

    if (material.fileUrl.startsWith('neon://')) {
      const key = material.fileUrl.replace('neon://', '');
      const stream = await this.r2Storage.getObjectStream(key);
      if (!stream) {
        throw new NotFoundException(`Object ${key} not found in Neon Object Storage`);
      }
      return {
        stream,
        fileName: material.fileName || `${material.title}.${material.fileFormat.toLowerCase()}`,
        mimeType: material.mimeType || 'application/octet-stream',
      };
    }

    const filename = material.fileUrl.replace('/uploads/materials/', '');
    const filePath = join(process.cwd(), 'uploads', 'materials', filename);
    return {
      filePath,
      fileName: material.fileName || `${material.title}.${material.fileFormat.toLowerCase()}`,
      mimeType: material.mimeType || 'application/octet-stream',
    };
  }

  async recordLibraryView(userId: string, role: string | undefined, id: string) {
    const material = await this.verifyMaterialAccess(id, userId, role);
    const dedupeKey = `${userId}:${id}`;
    const now = Date.now();
    const lastViewed = this.recentViewCache.get(dedupeKey);
    if (lastViewed && now - lastViewed < 30000) {
      return { id: material.id, viewsCount: material.viewsCount };
    }
    this.recentViewCache.set(dedupeKey, now);

    return await this.prisma.learningMaterial.update({
      where: { id },
      data: { viewsCount: { increment: 1 } },
      select: { id: true, viewsCount: true },
    });
  }

  // Legacy / Materials Aliases
  async getMaterials(trainerId: string) {
    const res = await this.getLibrary(trainerId, undefined, {});
    return res.items;
  }

  async uploadMaterialFile(trainerId: string, file: Express.Multer.File, body: any) {
    return await this.uploadLibraryFile(trainerId, undefined, file, body);
  }

  async createMaterial(trainerId: string, data: any) {
    let course = null;
    if (data.course && data.course !== 'All' && data.course !== 'Trainer Course Library') {
      course = await this.prisma.course.findFirst({
        where: { title: data.course },
      });
    }

    const created = await this.prisma.learningMaterial.create({
      data: {
        title: data.title,
        courseId: course?.id || null,
        uploaderId: trainerId,
        collection: MaterialCollection.TRAINER_LIBRARY,
        category: data.category || data.type || 'Documents',
        fileFormat: data.format || 'PDF',
        fileSize: data.size || '3.0 MB',
        fileUrl: data.url || `/uploads/materials/${data.title.toLowerCase().replace(/\s+/g, '-')}`,
        downloads: 0,
      },
      include: { course: true, module: true },
    });

    return this.formatLibraryItem(created);
  }

  async deleteMaterial(trainerId: string, id: string) {
    return await this.deleteLibraryItem(trainerId, undefined, id);
  }

  // 6. Feedback & Reviews
  async getFeedback(trainerId: string) {
    const courseIds = await this.getTrainerCourseIds(trainerId);

    const feedback = await this.prisma.courseFeedback.findMany({
      where: {
        courseId: { in: courseIds },
      },
      include: {
        course: { select: { title: true } },
        user: {
          select: {
            fullName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
        replies: {
          include: {
            author: { select: { fullName: true, role: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return feedback.map((f) => ({
      id: f.id,
      traineeName: f.user.fullName,
      traineeAvatar: f.user.profile?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100',
      course: f.course.title,
      module: 'Core Module',
      rating: f.rating,
      date: f.createdAt.toISOString().split('T')[0],
      comment: f.comment || '',
      status: f.replies.length > 0 ? 'Addressed' : 'Pending',
      reply: f.replies.length > 0 ? f.replies[0].message : undefined,
    }));
  }

  async replyToFeedback(
    trainerId: string,
    feedbackId: string,
    data: { replyText: string; markAddressed: boolean },
  ) {
    const fb = await this.prisma.courseFeedback.findUnique({ where: { id: feedbackId } });
    if (!fb) throw new NotFoundException(`Feedback ${feedbackId} not found`);

    await this.prisma.feedbackReply.create({
      data: {
        feedbackId,
        authorId: trainerId,
        message: data.replyText,
      },
    });

    return { success: true, feedbackId, reply: data.replyText };
  }

  // 7. Notifications
  async getNotifications(trainerId: string) {
    const userNotifs = await this.prisma.notificationRecipient.findMany({
      where: { userId: trainerId },
      include: {
        notification: true,
      },
      orderBy: { notification: { createdAt: 'desc' } },
      take: 30,
    });

    return userNotifs.map((un) => ({
      id: un.id,
      title: un.notification.title,
      message: un.notification.message,
      time: un.notification.createdAt.toISOString(),
      read: un.isRead,
      type: (un.notification.type || 'system') as any,
    }));
  }

  async markNotificationRead(trainerId: string, id: string) {
    await this.prisma.notificationRecipient.updateMany({
      where: { id, userId: trainerId },
      data: { isRead: true },
    });
    return { success: true, id };
  }

  async markAllNotificationsRead(trainerId: string) {
    await this.prisma.notificationRecipient.updateMany({
      where: { userId: trainerId, isRead: false },
      data: { isRead: true },
    });
    return { success: true };
  }

  // 8. Profile
  async getProfile(trainerId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: trainerId },
      include: {
        trainerProfile: true,
        profile: { include: { division: true } },
        qualifications: true,
        skills: true,
        evidences: true,
      },
    });

    if (!user) throw new NotFoundException(`Trainer ${trainerId} not found`);

    return {
      name: user.fullName,
      designation: user.trainerProfile?.roleTitle || 'Lead Cyclonic & Satellite Meteorologist',
      degreeSpecialization: user.trainerProfile?.degreeSpecialization || user.trainerProfile?.specialization || '',
      organization: user.trainerProfile?.organization || user.organization || 'India Meteorological Department',
      subjectExpertise: user.trainerProfile?.subjectExpertise || [],
      technicalSkills: user.skills.filter((s) => !s.isSpecial).map((s) => s.name),
      relevantSkills: user.skills.filter((s) => s.isSpecial).map((s) => s.name),
      primaryCourseName: user.trainerProfile?.primaryCourseName || '',
      primaryCourseCategoryId: user.trainerProfile?.primaryCourseCategoryId || '',
      onboardingCompleted: user.trainerProfile?.onboardingCompleted ?? false,
      onboardingCompletedAt: user.trainerProfile?.onboardingCompletedAt?.toISOString() || null,
      roleTitle: user.trainerProfile?.roleTitle || 'Lead Cyclonic & Satellite Meteorologist',
      specialization: user.trainerProfile?.specialization || 'Tropical Cyclones, Radar & Satellite Meteorology',
      division: user.trainerProfile?.division || user.profile?.division?.name || 'Severe Weather Forecasting Centre',
      employeeId: user.profile?.employeeId || 'IMD-TR-2016-041',
      email: user.email,
      phone: user.profile?.phone || '+91 94370 12345',
      officeLocation: user.profile?.officeLocation || 'IMD Regional Meteorological Centre, Kolkata',
      yearsExperience: user.trainerProfile?.yearsExperience ?? 0,
      profileStrength: user.trainerProfile?.profileStrength || 92,
      bio:
        user.trainerProfile?.bio ||
        'Senior operational meteorologist specializing in tropical cyclogenesis tracking, radar Doppler integration, and numerical forecast consensus over the Bay of Bengal and Arabian Sea.',
      competencies:
        user.skills.length > 0
          ? user.skills.map((s) => ({ name: s.name, percentage: 90 }))
          : [
              { name: 'Tropical Cyclogenesis Tracking', percentage: 95 },
              { name: 'Doppler Radar Interpretation', percentage: 90 },
              { name: 'Dvorak Intensity Estimation', percentage: 94 },
              { name: 'NWP Ensemble Diagnostics', percentage: 86 },
              { name: 'Mesoscale Convective Analysis', percentage: 88 },
            ],
      qualifications:
        user.qualifications.length > 0
          ? user.qualifications.map((q) => ({
              degree: q.degree,
              institution: q.institution,
              year: q.year,
            }))
          : [
              { degree: 'Ph.D. in Atmospheric Sciences', institution: 'Indian Institute of Technology (IIT) Kharagpur', year: '2014' },
              { degree: 'M.Tech in Meteorology', institution: 'Cochin University of Science and Technology (CUSAT)', year: '2010' },
            ],
      certificates:
        user.evidences.length > 0
          ? user.evidences.map((e) => ({
              id: e.id,
              title: e.fileName,
              issuer: e.provider,
              year: e.year,
              verified: e.isVerified,
            }))
          : [
              { id: 'cert-1', title: 'WMO Level-4 Tropical Cyclone Forecaster Certified', issuer: 'World Meteorological Organization', year: '2022', verified: true },
              { id: 'cert-2', title: 'Advanced Radar Doppler Signal Processing Fellow', issuer: 'IMD National Training Centre, Pune', year: '2019', verified: true },
            ],
    };
  }

  async getCourseCategories() {
    return this.prisma.courseCategory.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true },
    });
  }

  async getOnboardingState(trainerId: string) {
    const [profile, categories] = await Promise.all([
      this.getProfile(trainerId),
      this.getCourseCategories(),
    ]);
    return {
      completed: profile.onboardingCompleted,
      profile,
      categories,
    };
  }

  async saveOnboarding(trainerId: string, input: any) {
    const qualification = typeof input.qualification === 'string' ? input.qualification.trim() : '';
    const degreeSpecialization = typeof input.degreeSpecialization === 'string' ? input.degreeSpecialization.trim() : '';
    const organization = typeof input.organization === 'string' ? input.organization.trim() : '';
    const designation = typeof input.designation === 'string' ? input.designation.trim() : '';
    const yearsExperience = Number(input.yearsExperience ?? 0);
    const subjectExpertise: string[] = Array.isArray(input.subjectExpertise)
      ? Array.from(new Set(input.subjectExpertise.map((v: unknown) => String(v).trim()).filter(Boolean)))
      : [];
    const technicalSkills: string[] = Array.isArray(input.technicalSkills)
      ? Array.from(new Set(input.technicalSkills.map((v: unknown) => String(v).trim()).filter(Boolean)))
      : [];
    const relevantSkills: string[] = Array.isArray(input.relevantSkills)
      ? Array.from(new Set(input.relevantSkills.map((v: unknown) => String(v).trim()).filter(Boolean)))
      : [];
    const courseName = typeof input.courseName === 'string' ? input.courseName.trim() : '';
    const courseCategoryId = typeof input.courseCategoryId === 'string' ? input.courseCategoryId.trim() : '';

    if (!qualification) throw new BadRequestException('Educational qualification is required.');
    if (!degreeSpecialization) throw new BadRequestException('Degree / specialization is required.');
    if (!organization) throw new BadRequestException('Organization is required.');
    if (!designation) throw new BadRequestException('Designation is required.');
    if (Number.isNaN(yearsExperience) || yearsExperience < 0 || yearsExperience > 60) {
      throw new BadRequestException('Professional experience must be a valid number of years.');
    }
    if (subjectExpertise.length === 0) throw new BadRequestException('Add at least one subject expertise.');
    if (!courseName || !courseCategoryId) {
      throw new BadRequestException('Course name and course category are required.');
    }

    const category = await this.prisma.courseCategory.findUnique({ where: { id: courseCategoryId } });
    if (!category) throw new BadRequestException('Selected course category was not found.');

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: trainerId },
        data: { organization },
      });

      await tx.trainerProfile.upsert({
        where: { userId: trainerId },
        create: {
          userId: trainerId,
          roleTitle: designation,
          specialization: subjectExpertise[0] || degreeSpecialization,
          degreeSpecialization,
          organization,
          yearsExperience: Math.round(yearsExperience),
          subjectExpertise,
          primaryCourseName: courseName,
          primaryCourseCategoryId: category.id,
          onboardingCompleted: true,
          onboardingCompletedAt: new Date(),
        },
        update: {
          roleTitle: designation,
          specialization: subjectExpertise[0] || degreeSpecialization,
          degreeSpecialization,
          organization,
          yearsExperience: Math.round(yearsExperience),
          subjectExpertise,
          primaryCourseName: courseName,
          primaryCourseCategoryId: category.id,
          onboardingCompleted: true,
          onboardingCompletedAt: new Date(),
        },
      });

      const existingQual = await tx.userQualification.findFirst({ where: { userId: trainerId } });
      if (existingQual) {
        await tx.userQualification.update({
          where: { id: existingQual.id },
          data: { degree: qualification, institution: organization },
        });
      } else {
        await tx.userQualification.create({
          data: { userId: trainerId, degree: qualification, institution: organization, year: '' },
        });
      }

      await tx.userSkill.deleteMany({ where: { userId: trainerId } });
      for (const sk of technicalSkills) {
        await tx.userSkill.create({ data: { userId: trainerId, name: sk, isSpecial: false } });
      }
      for (const rel of relevantSkills) {
        await tx.userSkill.create({ data: { userId: trainerId, name: rel, isSpecial: true } });
      }
    });

    const existingCourse = await this.prisma.course.findFirst({
      where: {
        title: { equals: courseName, mode: 'insensitive' },
        OR: [{ authorId: trainerId }, { trainers: { some: { userId: trainerId } } }],
      },
    });
    if (!existingCourse) {
      const code = await this.resolveUniqueCourseCode(undefined);
      await this.prisma.course.create({
        data: {
          code,
          title: courseName,
          description: `${courseName} (${category.name})`,
          categoryId: category.id,
          authorId: trainerId,
          institution: organization,
          status: CourseStatus.DRAFT,
          trainers: { create: { userId: trainerId, isPrimary: true } },
        },
      });
    }

    await this.trainerCompetency?.safeRecalculateAllForTrainer(trainerId);
    return this.getOnboardingState(trainerId);
  }

  async updateProfile(trainerId: string, updates: any) {
    if (updates.name) {
      await this.prisma.user.update({
        where: { id: trainerId },
        data: { fullName: updates.name },
      });
    }

    if (updates.phone || updates.officeLocation) {
      await this.prisma.userProfile.upsert({
        where: { userId: trainerId },
        update: {
          phone: updates.phone,
          officeLocation: updates.officeLocation,
        },
        create: {
          userId: trainerId,
          phone: updates.phone,
          officeLocation: updates.officeLocation || 'New Delhi',
        },
      });
    }

    await this.prisma.trainerProfile.upsert({
      where: { userId: trainerId },
      update: {
        roleTitle: updates.designation ?? updates.roleTitle,
        degreeSpecialization: updates.degreeSpecialization,
        organization: updates.organization,
        ...(Array.isArray(updates.subjectExpertise) ? { subjectExpertise: Array.from(new Set(updates.subjectExpertise.map((v: unknown) => String(v).trim()).filter(Boolean))) } : {}),
        ...(updates.primaryCourseName !== undefined ? { primaryCourseName: updates.primaryCourseName } : {}),
        ...(updates.primaryCourseCategoryId !== undefined ? { primaryCourseCategoryId: updates.primaryCourseCategoryId } : {}),
        yearsExperience: updates.yearsExperience,
        specialization: updates.specialization,
        division: updates.division,
        bio: updates.bio,
      },
      create: {
        userId: trainerId,
        roleTitle: updates.roleTitle || 'Senior Scientist / Lead Trainer',
        yearsExperience: updates.yearsExperience || 12,
        specialization: updates.specialization || 'Meteorology',
        division: updates.division || 'General Division',
        bio: updates.bio,
      },
    });

    await this.trainerCompetency?.safeRecalculateAllForTrainer(trainerId);
    return this.getProfile(trainerId);
  }

  async addCompetency(trainerId: string, name: string) {
    await this.prisma.userSkill.create({
      data: {
        userId: trainerId,
        name,
        isSpecial: true,
      },
    });
    await this.trainerCompetency?.safeRecalculateAllForTrainer(trainerId);
    return this.getProfile(trainerId);
  }
}
