import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AssessmentStatus, CourseStatus, MaterialCollection, QuestionType, Role } from '@prisma/client';
import { join } from 'path';
import { PrismaService } from '../../database/prisma.service';
import { SubmitAssessmentDto } from './dto/trainee-assessment.dto';

@Injectable()
export class TraineeService {
  constructor(private readonly prisma: PrismaService) {}

  private async syncDueAssessmentStatuses() {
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

  private formatTypeLabel(type: string): string {
    switch (type) {
      case 'QUIZ':
      case 'DIAGNOSTIC':
        return 'Quick Quiz';
      case 'ASSIGNMENT':
        return 'Assignment';
      case 'PRACTICE':
        return 'Practice Test';
      case 'FINAL':
      case 'CERTIFICATION':
        return 'Final Evaluation';
      case 'MIDTERM':
        return 'Mid-term';
      default:
        return 'Quick Quiz';
    }
  }

  async getCourses(userId: string) {
    await this.syncDueAssessmentStatuses();

    const courses = await this.prisma.course.findMany({
      where: {
        OR: [
          { status: CourseStatus.ACTIVE },
          { enrollments: { some: { userId } } },
        ],
      },
      include: {
        category: true,
        author: { select: { fullName: true } },
        modules: {
          orderBy: { sequenceNumber: 'asc' },
          include: { lessons: { orderBy: { sequenceNumber: 'asc' } } },
        },
        enrollments: {
          where: { userId },
          select: { id: true, status: true, completionPercentage: true },
        },
        assessments: {
          where: {
            status: { in: [AssessmentStatus.LIVE, AssessmentStatus.SCHEDULED, AssessmentStatus.COMPLETED] },
          },
          include: {
            questions: { select: { id: true } },
            attempts: {
              where: { userId },
              orderBy: { submittedAt: 'desc' },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        reviews: { select: { rating: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return courses.map((c) => {
      const enrollment = c.enrollments[0];
      const avgRating =
        c.reviews.length > 0
          ? Number((c.reviews.reduce((s, r) => s + r.rating, 0) / c.reviews.length).toFixed(1))
          : 4.8;

      return {
        id: c.id,
        code: c.code,
        title: c.title,
        subject: c.category?.name || 'Meteorology',
        trainer: c.author?.fullName || 'IMD Faculty',
        institution: c.institution,
        imageUrl: c.imageUrl,
        modulesCount: c.modules.length,
        languages: ['English'],
        enrolled: Boolean(enrollment),
        progress: enrollment?.completionPercentage || 0,
        deadline: c.deadline || 'Rolling',
        status: enrollment
          ? enrollment.completionPercentage >= 100
            ? 'Completed'
            : 'Enrolled'
          : 'Available',
        rating: avgRating,
        reviewsCount: c.reviews.length,
        level:
          c.level === 'BEGINNER'
            ? 'Beginner'
            : c.level === 'ADVANCED'
            ? 'Advanced'
            : 'Intermediate',
        hours: c.duration,
        description: c.description,
        assessments: c.assessments.map((a) => ({
          id: a.id,
          title: a.title,
          type: this.formatTypeLabel(a.type),
          instructions: a.instructions || '',
          status: a.status,
          timeLimitMinutes: a.timeLimitMinutes,
          totalMarks: a.totalMarks,
          passMarks: a.passMarks,
          maxAttempts: a.maxAttempts,
          attemptsUsed: a.attempts.length,
          latestScore: a.attempts[0]?.percentage ?? null,
          deadline: a.deadline ? a.deadline.toISOString() : null,
          scheduledAt: a.scheduledAt ? a.scheduledAt.toISOString() : null,
          questionsCount: a.questions.length,
        })),
      };
    });
  }

  async enrollCourse(userId: string, courseId: string) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException(`Course ${courseId} not found`);

    const enrollment = await this.prisma.courseEnrollment.upsert({
      where: { courseId_userId: { courseId, userId } },
      update: {},
      create: {
        courseId,
        userId,
        completionPercentage: 0,
      },
    });

    return enrollment;
  }

  async getAssessments(userId: string, courseIdFilter?: string) {
    await this.syncDueAssessmentStatuses();

    const enrollments = await this.prisma.courseEnrollment.findMany({
      where: { userId },
      select: { courseId: true },
    });
    const enrolledCourseIds = new Set(enrollments.map((e) => e.courseId));

    const whereClause: any = {
      status: { in: [AssessmentStatus.LIVE, AssessmentStatus.SCHEDULED, AssessmentStatus.COMPLETED] },
      ...(courseIdFilter ? { courseId: courseIdFilter } : {}),
      OR: [
        { courseId: { in: Array.from(enrolledCourseIds) } },
        { attempts: { some: { userId } } },
        { courseId: null },
      ],
    };

    const assessments = await this.prisma.assessment.findMany({
      where: whereClause,
      include: {
        course: { select: { id: true, title: true } },
        module: { select: { id: true, title: true } },
        questions: { select: { id: true, points: true } },
        attempts: {
          select: {
            id: true,
            userId: true,
            attemptNumber: true,
            score: true,
            maxScore: true,
            percentage: true,
            passed: true,
            timeTakenSec: true,
            gradingStatus: true,
            submittedAt: true,
          },
          orderBy: { submittedAt: 'desc' },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    const now = new Date();
    return assessments.map((a) => {
      const myAttempts = a.attempts.filter((att) => att.userId === userId);
      const latest = myAttempts[0];
      const allAttempts = a.attempts;
      const classAvgScore =
        allAttempts.length > 0
          ? Math.round(
              allAttempts.reduce((sum, att) => sum + (att.percentage ?? att.score ?? 0), 0) /
                allAttempts.length,
            )
          : 0;

      const isEnrolled = !a.courseId || enrolledCourseIds.has(a.courseId);
      const canAttempt =
        isEnrolled &&
        a.status === AssessmentStatus.LIVE &&
        myAttempts.length < a.maxAttempts &&
        (!a.deadline || a.deadline > now);

      let displayStatus: 'Live' | 'Upcoming' | 'Completed' = 'Live';
      if (myAttempts.length > 0 && (!canAttempt || myAttempts.some((m) => m.passed))) {
        displayStatus = 'Completed';
      } else if (a.status === AssessmentStatus.SCHEDULED) {
        displayStatus = 'Upcoming';
      } else if (a.status === AssessmentStatus.COMPLETED) {
        displayStatus = 'Completed';
      }

      return {
        id: a.id,
        title: a.title,
        instructions: a.instructions || '',
        type: this.formatTypeLabel(a.type),
        courseTitle: a.course?.title || 'Core Meteorology',
        courseId: a.courseId || '',
        moduleTitle: a.module?.title || '',
        deadline: a.deadline ? a.deadline.toISOString() : null,
        scheduledAt: a.scheduledAt ? a.scheduledAt.toISOString() : null,
        attemptsUsed: myAttempts.length,
        maxAttempts: a.maxAttempts,
        status: displayStatus,
        backendStatus: a.status,
        canAttempt,
        isEnrolled,
        score: latest ? Math.round(latest.percentage) : undefined,
        rawScore: latest?.score,
        totalMarks: a.totalMarks,
        passMark: a.passMarks,
        passed: latest?.passed,
        gradingStatus: latest?.gradingStatus,
        timeLimitMinutes: a.timeLimitMinutes,
        completedDate: latest ? latest.submittedAt.toISOString() : undefined,
        timeTakenMinutes: latest ? Math.max(1, Math.round((latest.timeTakenSec || 60) / 60)) : undefined,
        classAvgScore,
        questionsCount: a.questions.length,
      };
    });
  }

  async getAssessmentForAttempt(userId: string, role: string, assessmentId: string) {
    await this.syncDueAssessmentStatuses();

    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        course: { select: { id: true, title: true } },
        module: { select: { id: true, title: true } },
        questions: {
          include: { options: { orderBy: { indexNum: 'asc' } } },
          orderBy: { sequenceNumber: 'asc' },
        },
        attempts: {
          where: { userId },
          orderBy: { submittedAt: 'desc' },
        },
      },
    });

    if (!assessment) {
      throw new NotFoundException(`Assessment ${assessmentId} not found`);
    }

    if (assessment.courseId && role === Role.TRAINEE) {
      const enrolled = await this.prisma.courseEnrollment.findUnique({
        where: { courseId_userId: { courseId: assessment.courseId, userId } },
      });
      if (!enrolled) {
        throw new ForbiddenException('You must be enrolled in the associated course to access this assessment.');
      }
    }

    const now = new Date();
    if (assessment.status !== AssessmentStatus.LIVE) {
      if (assessment.status === AssessmentStatus.SCHEDULED) {
        throw new BadRequestException(
          `This assessment is scheduled for ${assessment.scheduledAt?.toISOString() || 'a future time'}.`,
        );
      }
      throw new BadRequestException('This assessment is no longer accepting submissions.');
    }

    if (assessment.deadline && assessment.deadline <= now) {
      throw new BadRequestException('The submission deadline for this assessment has passed.');
    }

    if (assessment.attempts.length >= assessment.maxAttempts) {
      throw new BadRequestException(
        `You have already used all ${assessment.maxAttempts} allowed attempts for this assessment.`,
      );
    }

    let orderedQuestions = [...assessment.questions];
    if (assessment.shuffleQuestions) {
      orderedQuestions = orderedQuestions.sort(() => Math.random() - 0.5);
    }

    // Security: NEVER send isCorrect, correctAnswerText, or explanation during active attempt
    return {
      id: assessment.id,
      title: assessment.title,
      instructions: assessment.instructions || '',
      type: this.formatTypeLabel(assessment.type),
      courseId: assessment.courseId || '',
      courseTitle: assessment.course?.title || 'Core Meteorology',
      moduleTitle: assessment.module?.title || '',
      timeLimitMinutes: assessment.timeLimitMinutes,
      totalMarks: assessment.totalMarks,
      passMarks: assessment.passMarks,
      maxAttempts: assessment.maxAttempts,
      attemptsUsed: assessment.attempts.length,
      deadline: assessment.deadline ? assessment.deadline.toISOString() : null,
      detectTabSwitching: assessment.detectTabSwitching,
      questions: orderedQuestions.map((q, idx) => ({
        id: q.id,
        sequenceNumber: idx + 1,
        prompt: q.prompt,
        type: q.type,
        points: q.points,
        topic: q.topic || '',
        options:
          q.type === QuestionType.MCQ ||
          q.type === QuestionType.TRUE_FALSE ||
          q.type === QuestionType.MULTI_SELECT
            ? q.options.map((o) => ({
                id: o.id,
                text: o.text,
                indexNum: o.indexNum,
              }))
            : [],
      })),
    };
  }

  async submitAssessment(
    userId: string,
    role: string,
    assessmentId: string,
    dto: SubmitAssessmentDto,
  ) {
    await this.syncDueAssessmentStatuses();

    return await this.prisma.$transaction(
      async (tx) => {
        const assessment = await tx.assessment.findUnique({
          where: { id: assessmentId },
          include: {
            questions: { include: { options: true }, orderBy: { sequenceNumber: 'asc' } },
          },
        });
        if (!assessment) {
          throw new NotFoundException(`Assessment ${assessmentId} not found`);
        }

        if (assessment.courseId && role === Role.TRAINEE) {
          const enrolled = await tx.courseEnrollment.findUnique({
            where: { courseId_userId: { courseId: assessment.courseId, userId } },
          });
          if (!enrolled) {
            throw new ForbiddenException('You must be enrolled in the associated course to submit.');
          }
        }

        if (assessment.status !== AssessmentStatus.LIVE) {
          throw new BadRequestException('Assessment is not open for submissions.');
        }

        const now = new Date();
        // Allow 60s grace window in case timer auto-submit fired right at boundary
        if (assessment.deadline && assessment.deadline.getTime() + 60_000 < now.getTime()) {
          throw new BadRequestException('Submission deadline has passed.');
        }

        const priorAttempts = await tx.assessmentAttempt.findMany({
          where: { assessmentId, userId },
          orderBy: { submittedAt: 'desc' },
        });

        if (priorAttempts.length >= assessment.maxAttempts) {
          throw new BadRequestException('Maximum attempts reached for this assessment.');
        }

        // Prevent duplicate accidental double-submission within 5 seconds
        if (
          priorAttempts[0] &&
          now.getTime() - priorAttempts[0].submittedAt.getTime() < 5000
        ) {
          throw new BadRequestException('Duplicate submission detected. Your attempt was already recorded.');
        }

        const answerMap = new Map(dto.answers.map((a) => [a.questionId, a]));

        let earnedScore = 0;
        let hasPendingManualReview = false;
        const maxScore =
          assessment.questions.reduce((s, q) => s + q.points, 0) || assessment.totalMarks || 100;

        const answersToCreate = assessment.questions.map((q) => {
          const submitted = answerMap.get(q.id);
          let isCorrect = false;
          let marksAwarded = 0;
          let selectedId: string | null = null;
          const textAnswer = submitted?.textAnswer?.trim() || null;

          if (
            q.type === QuestionType.MCQ ||
            q.type === QuestionType.TRUE_FALSE ||
            q.type === QuestionType.MULTI_SELECT
          ) {
            if (submitted?.selectedOptionId) {
              const matchedOpt = q.options.find((o) => o.id === submitted.selectedOptionId);
              if (matchedOpt) {
                selectedId = matchedOpt.id;
                isCorrect = matchedOpt.isCorrect;
                if (isCorrect) {
                  marksAwarded = q.points;
                }
              }
            }
          } else if (q.type === QuestionType.SHORT_ANSWER) {
            if (textAnswer && q.correctAnswerText) {
              const accepted = q.correctAnswerText
                .split('|')
                .map((s) => s.trim().toLowerCase())
                .filter(Boolean);
              const normalizedInput = textAnswer.toLowerCase();
              isCorrect = accepted.some(
                (key) => normalizedInput === key || normalizedInput.includes(key),
              );
              if (isCorrect) {
                marksAwarded = q.points;
              }
            }
          } else if (q.type === QuestionType.DESCRIPTIVE) {
            hasPendingManualReview = true;
          }

          earnedScore += marksAwarded;

          return {
            questionId: q.id,
            selectedId,
            textAnswer,
            isCorrect,
            marksAwarded,
          };
        });

        const percentage = maxScore > 0 ? Number(((earnedScore / maxScore) * 100).toFixed(1)) : 0;
        const passed = earnedScore >= assessment.passMarks;

        const attempt = await tx.assessmentAttempt.create({
          data: {
            assessmentId,
            userId,
            attemptNumber: priorAttempts.length + 1,
            score: earnedScore,
            maxScore,
            percentage,
            passed,
            timeTakenSec: dto.timeTakenSec,
            tabSwitchCount: dto.tabSwitchCount || 0,
            gradingStatus: hasPendingManualReview ? 'PENDING_REVIEW' : 'GRADED',
            answers: {
              create: answersToCreate,
            },
          },
          include: {
            answers: true,
          },
        });

        return {
          attemptId: attempt.id,
          assessmentId: attempt.assessmentId,
          attemptNumber: attempt.attemptNumber,
          score: attempt.score,
          maxScore: attempt.maxScore,
          percentage: Math.round(attempt.percentage),
          passed: attempt.passed,
          gradingStatus: attempt.gradingStatus,
          timeTakenSec: attempt.timeTakenSec,
          submittedAt: attempt.submittedAt.toISOString(),
        };
      },
      { maxWait: 10000, timeout: 30000 },
    );
  }

  async getAssessmentResult(userId: string, assessmentId: string) {
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        course: { select: { title: true } },
        questions: {
          include: { options: { orderBy: { indexNum: 'asc' } } },
          orderBy: { sequenceNumber: 'asc' },
        },
        attempts: {
          orderBy: { submittedAt: 'desc' },
          include: { answers: true },
        },
      },
    });
    if (!assessment) {
      throw new NotFoundException(`Assessment ${assessmentId} not found`);
    }

    const myAttempts = assessment.attempts.filter((a) => a.userId === userId);
    const latest = myAttempts[0];
    if (!latest) {
      throw new NotFoundException('No submitted attempt found for this assessment.');
    }

    const classAvgScore =
      assessment.attempts.length > 0
        ? Math.round(
            assessment.attempts.reduce((s, a) => s + (a.percentage ?? a.score ?? 0), 0) /
              assessment.attempts.length,
          )
        : Math.round(latest.percentage);

    const now = new Date();
    const canRevealAnswers =
      !assessment.showAnswersAfterDeadline ||
      !assessment.deadline ||
      assessment.deadline <= now;

    const weakTopicsMap = new Map<string, number>();

    const answerReview = assessment.questions.map((q, idx) => {
      const ans = latest.answers.find((a) => a.questionId === q.id);
      const selectedOpt = ans?.selectedId ? q.options.find((o) => o.id === ans.selectedId) : null;
      const correctOpt = q.options.find((o) => o.isCorrect);
      const isCorrect = ans?.isCorrect ?? false;

      if (!isCorrect) {
        const topicName = q.topic || assessment.course?.title || 'Core Concepts';
        weakTopicsMap.set(topicName, (weakTopicsMap.get(topicName) || 0) + 1);
      }

      return {
        questionId: q.id,
        questionNumber: idx + 1,
        prompt: q.prompt,
        type: q.type,
        points: q.points,
        yourAnswer: selectedOpt ? selectedOpt.text : ans?.textAnswer || 'Not answered',
        correctAnswer: canRevealAnswers
          ? correctOpt
            ? correctOpt.text
            : q.correctAnswerText || 'Trainer graded'
          : null,
        explanation: canRevealAnswers ? q.explanation || '' : '',
        isCorrect,
        marksAwarded: ans?.marksAwarded ?? 0,
        feedback: ans?.feedback || '',
      };
    });

    // Sort incorrect answers first as indicated by UI ("Incorrect answers first")
    answerReview.sort((a, b) => Number(a.isCorrect) - Number(b.isCorrect));

    const correctCount = answerReview.filter((r) => r.isCorrect).length;

    return {
      assessmentId: assessment.id,
      title: assessment.title,
      courseTitle: assessment.course?.title || 'Core Meteorology',
      attemptNumber: latest.attemptNumber,
      score: latest.score,
      maxScore: latest.maxScore,
      percentage: Math.round(latest.percentage),
      passed: latest.passed,
      passMarks: assessment.passMarks,
      passPercentage:
        assessment.totalMarks > 0
          ? Math.round((assessment.passMarks / assessment.totalMarks) * 100)
          : 50,
      correctCount,
      totalQuestions: assessment.questions.length,
      timeTakenMinutes: Math.max(1, Math.round((latest.timeTakenSec || 60) / 60)),
      timeLimitMinutes: assessment.timeLimitMinutes,
      classAvgScore,
      gradingStatus: latest.gradingStatus,
      canRevealAnswers,
      submittedAt: latest.submittedAt.toISOString(),
      answerReview,
      weakTopics: Array.from(weakTopicsMap.entries()).map(([topic, wrongCount]) => ({
        topic,
        wrongCount,
      })),
    };
  }

  // ----------------------------------------------------
  // TRAINEE COURSE BOOK & TRAINER LIBRARY ACCESS
  // ----------------------------------------------------

  async getLibrary(userId: string) {
    const courses = await this.prisma.course.findMany({
      where: {
        OR: [{ status: CourseStatus.ACTIVE }, { enrollments: { some: { userId } } }],
      },
      include: {
        enrollments: {
          where: { userId },
          select: { id: true, completionPercentage: true, status: true },
        },
        materials: {
          include: {
            module: { select: { id: true, title: true, sequenceNumber: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return courses.map((c) => {
      const enrollment = c.enrollments[0];
      const isEnrolled = Boolean(enrollment);
      const accessible = isEnrolled;

      const formatItem = (m: any) => ({
        id: m.id,
        collection: m.collection,
        title: m.title,
        description: m.description || '',
        chapterTitle: m.chapterTitle || '',
        topicTitle: m.topicTitle || '',
        moduleId: m.moduleId || null,
        moduleTitle: m.module?.title || '',
        category: m.category || 'Documents',
        format: m.fileFormat || 'PDF',
        fileName: m.fileName || m.title,
        mimeType: m.mimeType || '',
        size: m.fileSize || '0 KB',
        url: accessible ? m.fileUrl : null,
        version: m.version || 'v1.0',
        tags: Array.isArray(m.tags) ? m.tags : [],
        viewsCount: m.viewsCount || 0,
        downloadsCount: m.downloads || 0,
        uploadDate: m.createdAt.toISOString().split('T')[0],
      });

      const courseBookItems = accessible
        ? c.materials.filter((m) => m.collection === MaterialCollection.COURSE_BOOK).map(formatItem)
        : [];
      const trainerLibraryItems = accessible
        ? c.materials
            .filter((m) => m.collection === MaterialCollection.TRAINER_LIBRARY)
            .map(formatItem)
        : [];

      return {
        courseId: c.id,
        courseTitle: c.title,
        courseCode: c.code,
        enrolled: isEnrolled,
        progress: enrollment?.completionPercentage || 0,
        accessible,
        courseBookCount: c.materials.filter((m) => m.collection === MaterialCollection.COURSE_BOOK).length,
        trainerLibraryCount: c.materials.filter(
          (m) => m.collection === MaterialCollection.TRAINER_LIBRARY,
        ).length,
        courseBookItems,
        trainerLibraryItems,
      };
    });
  }

  async downloadLibraryItem(userId: string, role: string, id: string) {
    const material = await this.prisma.learningMaterial.findUnique({ where: { id } });
    if (!material) throw new NotFoundException(`Material ${id} not found`);

    if (material.courseId && role === Role.TRAINEE) {
      const enrolled = await this.prisma.courseEnrollment.findUnique({
        where: { courseId_userId: { courseId: material.courseId, userId } },
      });
      if (!enrolled) {
        throw new ForbiddenException(
          'Access denied: you must be enrolled in this course to download its materials.',
        );
      }
    }

    await this.prisma.learningMaterial.update({
      where: { id },
      data: { downloads: { increment: 1 } },
    });

    const filename = material.fileUrl.replace('/uploads/materials/', '');
    return {
      filePath: join(process.cwd(), 'uploads', 'materials', filename),
      fileName: material.fileName || `${material.title}.${material.fileFormat.toLowerCase()}`,
    };
  }

  async recordLibraryView(userId: string, role: string, id: string) {
    const material = await this.prisma.learningMaterial.findUnique({ where: { id } });
    if (!material) throw new NotFoundException(`Material ${id} not found`);

    if (material.courseId && role === Role.TRAINEE) {
      const enrolled = await this.prisma.courseEnrollment.findUnique({
        where: { courseId_userId: { courseId: material.courseId, userId } },
      });
      if (!enrolled) {
        throw new ForbiddenException(
          'Access denied: you must be enrolled in this course to view its materials.',
        );
      }
    }

    return await this.prisma.learningMaterial.update({
      where: { id },
      data: { viewsCount: { increment: 1 } },
      select: { id: true, viewsCount: true },
    });
  }
}
