import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Response } from 'express';
import { TraineeService } from './trainee.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SaveAssessmentAnswersDto, SubmitAssessmentDto } from './dto/trainee-assessment.dto';

@Controller('trainee')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.TRAINEE, Role.TRAINER, Role.ADMIN)
export class TraineeController {
  constructor(private readonly traineeService: TraineeService) {}

  @Get('onboarding')
  @Roles(Role.TRAINEE)
  async getOnboardingState(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.getOnboardingState(userId) };
  }

  @Patch('onboarding/step')
  @Roles(Role.TRAINEE)
  async saveOnboardingStep(@CurrentUser('userId') userId: string, @Body() body: { step: number }) {
    return { success: true, data: await this.traineeService.saveOnboardingStep(userId, body.step) };
  }

  @Put('onboarding/profile')
  @Roles(Role.TRAINEE)
  async saveOnboardingProfile(@CurrentUser('userId') userId: string, @Body() body: any) {
    return { success: true, data: await this.traineeService.saveOnboardingProfile(userId, body) };
  }

  @Get('onboarding/preassessment')
  @Roles(Role.TRAINEE)
  async getOnboardingPreassessment(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.getOnboardingPreassessment(userId) };
  }

  @Post('onboarding/preassessment/start')
  @Roles(Role.TRAINEE)
  async startOnboardingPreassessment(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.startOnboardingPreassessment(userId) };
  }

  @Put('onboarding/preassessment/answers')
  @Roles(Role.TRAINEE)
  async saveOnboardingAnswer(@CurrentUser('userId') userId: string, @Body() body: { questionId: string; optionId: string }) {
    return { success: true, data: await this.traineeService.saveOnboardingAnswer(userId, body) };
  }

  @Post('onboarding/preassessment/submit')
  @Roles(Role.TRAINEE)
  async submitOnboardingPreassessment(
    @CurrentUser('userId') userId: string,
    @Body() body?: { timeTakenSec?: number },
  ) {
    return {
      success: true,
      data: await this.traineeService.submitOnboardingPreassessment(userId, body?.timeTakenSec),
    };
  }

  @Post('onboarding/complete')
  @Roles(Role.TRAINEE)
  async completeOnboarding(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.completeOnboarding(userId) };
  }

  @Get('profile')
  async getProfile(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.getProfile(userId) };
  }

  @Put('profile')
  async updateProfile(@CurrentUser('userId') userId: string, @Body() body: any) {
    return { success: true, data: await this.traineeService.updateProfile(userId, body) };
  }

  @Get('certificates')
  async getCertificates(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.getCertificates(userId) };
  }

  @Get('certificates/:id/download')
  async downloadCertificate(@CurrentUser('userId') userId: string, @Param('id') id: string, @Res() res: Response) {
    const signedUrl = await this.traineeService.getCertificateDownload(userId, id);
    return res.redirect(signedUrl);
  }

  @Post('evidence/upload')
  @Roles(Role.TRAINEE)
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_request, file, callback) => {
      if (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.mimetype)) {
        return callback(new BadRequestException('Only PDF, PNG, and JPEG evidence files are accepted.'), false);
      }
      callback(null, true);
    },
  }))
  async uploadEvidence(
    @CurrentUser('userId') userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: { provider?: string; year?: string },
  ) {
    return { success: true, data: await this.traineeService.uploadEvidence(userId, body, file) };
  }

  @Get('evidence/:id/download')
  async downloadEvidence(@CurrentUser('userId') userId: string, @Param('id') id: string, @Res() res: Response) {
    const signedUrl = await this.traineeService.getEvidenceDownload(userId, id);
    return res.redirect(signedUrl);
  }

  @Get('notifications')
  async getNotifications(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.getNotifications(userId) };
  }

  @Get('competencies')
  async getCompetencies(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.getCompetencies(userId) };
  }

  @Get('study-activity')
  async getStudyActivity(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.getStudyActivity(userId) };
  }

  @Post('study-activity')
  @Roles(Role.TRAINEE)
  async recordStudyActivity(
    @CurrentUser('userId') userId: string,
    @Body() body: { day: string; hours: number; topic: string },
  ) {
    return { success: true, data: await this.traineeService.recordStudyActivity(userId, body) };
  }

  @Get('mentors')
  async getMentors() {
    return { success: true, data: await this.traineeService.getMentors() };
  }

  @Get('mentor-requests')
  async getMentorRequests(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.getMentorRequests(userId) };
  }

  @Post('mentor-requests')
  @Roles(Role.TRAINEE)
  async requestMentorSession(
    @CurrentUser('userId') userId: string,
    @Body() body: { mentorId: string; topic: string; notes?: string },
  ) {
    return { success: true, data: await this.traineeService.requestMentorSession(userId, body) };
  }

  @Patch('notifications/read-all')
  async markAllNotificationsRead(@CurrentUser('userId') userId: string) {
    return { success: true, data: await this.traineeService.markAllNotificationsRead(userId) };
  }

  @Patch('notifications/:id/read')
  async markNotificationRead(@CurrentUser('userId') userId: string, @Param('id') id: string) {
    return { success: true, data: await this.traineeService.markNotificationRead(userId, id) };
  }

  @Get('courses')
  async getCourses(@CurrentUser('userId') userId: string) {
    return {
      success: true,
      data: await this.traineeService.getCourses(userId),
    };
  }

  @Get('saved-courses')
  async getSavedCourses(@CurrentUser('userId') userId: string) {
    return {
      success: true,
      data: await this.traineeService.getSavedCourses(userId),
    };
  }

  @Post('courses/:id/save')
  async saveCourse(
    @CurrentUser('userId') userId: string,
    @Param('id') courseId: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.saveCourse(userId, courseId),
    };
  }

  @Delete('courses/:id/save')
  async unsaveCourse(
    @CurrentUser('userId') userId: string,
    @Param('id') courseId: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.unsaveCourse(userId, courseId),
    };
  }

  @Get('courses/:id')
  async getCourseDetails(
    @CurrentUser('userId') userId: string,
    @Param('id') courseId: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.getCourseDetails(userId, courseId),
    };
  }

  @Post('courses/:id/enroll')
  @Roles(Role.TRAINEE)
  async enrollCourse(
    @CurrentUser('userId') userId: string,
    @Param('id') courseId: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.enrollCourse(userId, courseId),
    };
  }

  @Post('courses/:id/feedback')
  @Roles(Role.TRAINEE)
  async submitCourseFeedback(
    @CurrentUser('userId') userId: string,
    @Param('id') courseId: string,
    @Body() body: { rating: number; metrics?: Record<string, number>; comment?: string; feedbackSource?: string },
  ) {
    return { success: true, data: await this.traineeService.submitCourseFeedback(userId, courseId, body) };
  }

  @Put('lessons/:id/progress')
  @Roles(Role.TRAINEE)
  async updateLessonProgress(
    @CurrentUser('userId') userId: string,
    @Param('id') lessonId: string,
    @Body() body: { isCompleted?: boolean; positionSec?: number },
  ) {
    return {
      success: true,
      data: await this.traineeService.updateLessonProgress(userId, lessonId, body),
    };
  }

  @Get('lessons/:id/note')
  @Roles(Role.TRAINEE)
  async getLessonNote(
    @CurrentUser('userId') userId: string,
    @Param('id') lessonId: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.getLessonNote(userId, lessonId),
    };
  }

  @Put('lessons/:id/note')
  @Roles(Role.TRAINEE)
  async upsertLessonNote(
    @CurrentUser('userId') userId: string,
    @Param('id') lessonId: string,
    @Body('content') content: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.upsertLessonNote(userId, lessonId, content),
    };
  }

  @Delete('lessons/:id/note')
  @Roles(Role.TRAINEE)
  async deleteLessonNote(
    @CurrentUser('userId') userId: string,
    @Param('id') lessonId: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.deleteLessonNote(userId, lessonId),
    };
  }

  @Get('lessons/:id/discussions')
  async getLessonDiscussions(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: string,
    @Param('id') lessonId: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.getLessonDiscussions(userId, role, lessonId),
    };
  }

  @Post('lessons/:id/discussions')
  async createLessonDiscussion(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: string,
    @Param('id') lessonId: string,
    @Body('content') content: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.createLessonDiscussion(userId, role, lessonId, content),
    };
  }

  @Patch('lessons/discussions/:commentId')
  async updateLessonDiscussion(
    @CurrentUser('userId') userId: string,
    @Param('commentId') commentId: string,
    @Body('content') content: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.updateLessonDiscussion(userId, commentId, content),
    };
  }

  @Delete('lessons/discussions/:commentId')
  async deleteLessonDiscussion(
    @CurrentUser('userId') userId: string,
    @Param('commentId') commentId: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.deleteLessonDiscussion(userId, commentId),
    };
  }

  @Get('assessments')
  async getAssessments(
    @CurrentUser('userId') userId: string,
    @Query('courseId') courseId?: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.getAssessments(userId, courseId),
    };
  }

  @Get('assessments/:id')
  async getAssessmentForAttempt(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: string,
    @Param('id') assessmentId: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.getAssessmentForAttempt(userId, role, assessmentId),
    };
  }

  @Put('assessments/:id/answers')
  @Roles(Role.TRAINEE)
  async saveAssessmentAnswers(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: string,
    @Param('id') assessmentId: string,
    @Body() dto: SaveAssessmentAnswersDto,
  ) {
    return {
      success: true,
      data: await this.traineeService.saveAssessmentAnswers(userId, role, assessmentId, dto),
    };
  }

  @Post('assessments/:id/submit')
  async submitAssessment(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: string,
    @Param('id') assessmentId: string,
    @Body() dto: SubmitAssessmentDto,
  ) {
    return {
      success: true,
      data: await this.traineeService.submitAssessment(userId, role, assessmentId, dto),
    };
  }

  @Get('assessments/:id/results')
  async getAssessmentResult(
    @CurrentUser('userId') userId: string,
    @Param('id') assessmentId: string,
    @Query('attemptId') attemptId?: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.getAssessmentResult(userId, assessmentId, attemptId),
    };
  }

  @Get('library')
  async getLibrary(
    @CurrentUser('userId') userId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('collection') collection?: string,
    @Query('courseId') courseId?: string,
    @Query('category') category?: string,
    @Query('format') format?: string,
  ) {
    if (
      page !== undefined ||
      limit !== undefined ||
      search !== undefined ||
      collection !== undefined ||
      courseId !== undefined ||
      category !== undefined ||
      format !== undefined
    ) {
      return {
        success: true,
        data: await this.traineeService.getLibraryPaginated(userId, {
          page: page ? parseInt(page, 10) : 1,
          limit: limit ? parseInt(limit, 10) : 10,
          search,
          collection,
          courseId,
          category,
          format,
        }),
      };
    }
    return {
      success: true,
      data: await this.traineeService.getLibrary(userId),
    };
  }

  @Get('library/feedback-status')
  async getLibraryFeedbackStatus(
    @CurrentUser('userId') userId: string,
    @Query('courseId') courseId?: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.getLibraryFeedbackStatus(userId, courseId),
    };
  }

  @Get('library/:id/download')
  async downloadLibraryItem(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const fileInfo: any = await this.traineeService.downloadLibraryItem(userId, role, id);
    if (fileInfo.stream) {
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileInfo.fileName)}"`);
      if (fileInfo.mimeType) res.setHeader('Content-Type', fileInfo.mimeType);
      return fileInfo.stream.pipe(res);
    }
    return res.download(fileInfo.filePath, fileInfo.fileName);
  }

  @Get('library/:id/preview')
  async previewLibraryItem(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const result: any = await this.traineeService.previewLibraryItem(userId, role, id);
    if (result.signedUrl) {
      return res.json({ success: true, data: { url: result.signedUrl } });
    }
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(result.fileName)}"`);
    if (result.mimeType) res.setHeader('Content-Type', result.mimeType);
    return result.stream.pipe(res);
  }

  @Post('library/:id/view')
  async recordLibraryView(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.recordLibraryView(userId, role, id),
    };
  }
}
