import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage, memoryStorage } from 'multer';
import { R2StorageService } from '../../storage/r2-storage.service';
import { extname, join } from 'path';
import { existsSync, mkdirSync } from 'fs';
import { TrainerService } from './trainer.service';
import {
  CreateAssessmentDto,
  GradeAttemptDto,
  UpdateAssessmentDto,
  UpdateAssessmentStatusDto,
} from './dto/assessment.dto';
import { LibraryQueryDto, UpdateLibraryItemDto } from './dto/library.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';


const uploadsDir = join(process.cwd(), 'uploads', 'materials');
if (!existsSync(uploadsDir)) {
  mkdirSync(uploadsDir, { recursive: true });
}

const materialStorage = diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = extname(file.originalname).toLowerCase();
    cb(null, `mat-${uniqueSuffix}${ext}`);
  },
});

const allowedMimeRegex = /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|application\/vnd\.ms-powerpoint|application\/vnd\.openxmlformats-officedocument\.presentationml\.presentation|application\/vnd\.ms-excel|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|video\/mp4|video\/webm|image\/png|image\/jpeg|image\/jpg|application\/zip|application\/x-zip-compressed)$/i;

const allowedExtRegex = /\.(pdf|doc|docx|ppt|pptx|xls|xlsx|mp4|mp3|webm|png|jpg|jpeg|zip)$/i;
@Controller('trainer')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.TRAINER, Role.ADMIN)
export class TrainerController {
  constructor(
    private readonly trainerService: TrainerService,
    private readonly r2Storage: R2StorageService,
  ) {}

  // 1. Dashboard Metrics
  @Get('dashboard')
  async getDashboardMetrics(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.getDashboardMetrics(trainerId) };
  }

  // 2. Courses
  @Get('courses')
  async getCourses(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.getCourses(trainerId) };
  }

  @Post('courses')
  async createCourse(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string | undefined,
    @Body() data: any,
  ) {
    return { success: true, data: await this.trainerService.createCourse(trainerId, data, role) };
  }

  @Patch('courses/:id')
  async updateCourse(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string | undefined,
    @Param('id') id: string,
    @Body() updates: any,
  ) {
    return { success: true, data: await this.trainerService.updateCourse(trainerId, id, updates, role) };
  }

  @Post('courses/:id/modules')
  async addModuleToCourse(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string | undefined,
    @Param('id') id: string,
    @Body() moduleData: any,
  ) {
    return {
      success: true,
      data: await this.trainerService.addModuleToCourse(trainerId, id, moduleData, role),
    };
  }

  @Patch('modules/:id')
  async updateModule(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string | undefined,
    @Param('id') id: string,
    @Body() updates: any,
  ) {
    return {
      success: true,
      data: await this.trainerService.updateModule(trainerId, id, updates, role),
    };
  }

  @Delete('modules/:id')
  async deleteModule(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string | undefined,
    @Param('id') id: string,
  ) {
    return await this.trainerService.deleteModule(trainerId, id, role);
  }

  @Post('modules/:id/lessons')
  async addLessonToModule(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string | undefined,
    @Param('id') id: string,
    @Body() lessonData: any,
  ) {
    return {
      success: true,
      data: await this.trainerService.addLessonToModule(trainerId, id, lessonData, role),
    };
  }

  @Patch('lessons/:id')
  async updateLesson(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string | undefined,
    @Param('id') id: string,
    @Body() updates: any,
  ) {
    return {
      success: true,
      data: await this.trainerService.updateLesson(trainerId, id, updates, role),
    };
  }

  @Delete('lessons/:id')
  async deleteLesson(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string | undefined,
    @Param('id') id: string,
  ) {
    return await this.trainerService.deleteLesson(trainerId, id, role);
  }

  @Post('courses/:id/modules/reorder')
  async reorderModules(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string | undefined,
    @Param('id') id: string,
    @Body('moduleIds') moduleIds: string[],
  ) {
    return await this.trainerService.reorderModules(trainerId, id, moduleIds, role);
  }

  @Post('modules/:id/lessons/reorder')
  async reorderLessons(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string | undefined,
    @Param('id') id: string,
    @Body('lessonIds') lessonIds: string[],
  ) {
    return await this.trainerService.reorderLessons(trainerId, id, lessonIds, role);
  }

  // 3. Assessments
  @Get('assessments')
  async getAssessments(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
  ) {
    return { success: true, data: await this.trainerService.getAssessments(trainerId, role) };
  }

  @Get('assessments/question-bank')
  async getQuestionBank(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Query('type') type?: string,
    @Query('search') search?: string,
    @Query('courseId') courseId?: string,
  ) {
    return {
      success: true,
      data: await this.trainerService.getQuestionBank(trainerId, role, { type, search, courseId }),
    };
  }

  @Get('assessments/:id')
  async getAssessmentById(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
  ) {
    return {
      success: true,
      data: await this.trainerService.getAssessmentById(trainerId, role, id),
    };
  }

  @Get('assessments/:id/results')
  async getAssessmentResults(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
  ) {
    return {
      success: true,
      data: await this.trainerService.getAssessmentResults(trainerId, role, id),
    };
  }

  @Get('assessments/:id/export')
  async exportAssessmentResultsCsv(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { csv, fileName } = await this.trainerService.exportAssessmentResultsCsv(trainerId, role, id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(csv);
  }

  @Post('assessments')
  async createAssessment(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Body() data: CreateAssessmentDto,
  ) {
    return {
      success: true,
      data: await this.trainerService.createAssessment(trainerId, role, data),
    };
  }

  @Patch('assessments/:id')
  async updateAssessment(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Body() updates: UpdateAssessmentDto,
  ) {
    return {
      success: true,
      data: await this.trainerService.updateAssessment(trainerId, role, id, updates),
    };
  }

  @Patch('assessments/:id/status')
  async updateAssessmentStatus(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Body() dto: UpdateAssessmentStatusDto,
  ) {
    return {
      success: true,
      data: await this.trainerService.updateAssessmentStatus(trainerId, role, id, dto),
    };
  }

  @Patch('assessments/attempts/:attemptId/grade')
  async gradeAttempt(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('attemptId') attemptId: string,
    @Body() dto: GradeAttemptDto,
  ) {
    return {
      success: true,
      data: await this.trainerService.gradeAttempt(trainerId, role, attemptId, dto),
    };
  }

  @Delete('assessments/:id')
  async deleteAssessment(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
  ) {
    return {
      success: true,
      data: await this.trainerService.deleteAssessment(trainerId, role, id),
    };
  }

  // 4. Trainees
  @Get('trainees')
  async getTrainees(
    @CurrentUser('userId') trainerId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('courseId') courseId?: string,
    @Query('status') status?: string,
    @Query('division') division?: string,
  ) {
    if (page !== undefined || limit !== undefined) {
      return {
        success: true,
        data: await this.trainerService.getTraineesPaginated(trainerId, {
          page: page ? parseInt(page, 10) : 1,
          limit: limit ? parseInt(limit, 10) : 10,
          search,
          courseId,
          status,
          division,
        }),
      };
    }
    return { success: true, data: await this.trainerService.getTrainees(trainerId) };
  }

  @Get('trainees/export')
  async exportTraineesCsv(
    @CurrentUser('userId') trainerId: string,
    @Res() res: Response,
    @Query('search') search?: string,
    @Query('courseId') courseId?: string,
    @Query('status') status?: string,
    @Query('division') division?: string,
  ) {
    const csv = await this.trainerService.exportTraineesCsv(trainerId, {
      search,
      courseId,
      status,
      division,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="trainees-enrollments.csv"');
    res.send(csv);
  }

  @Get('trainees/:id')
  async getTraineeDetails(
    @CurrentUser('userId') trainerId: string,
    @Param('id') traineeId: string,
  ) {
    return {
      success: true,
      data: await this.trainerService.getTraineeDetails(trainerId, traineeId),
    };
  }

  @Get('trainees/:id/notes')
  async getTraineeNotes(
    @CurrentUser('userId') trainerId: string,
    @Param('id') traineeId: string,
    @Query('courseId') courseId?: string,
  ) {
    return {
      success: true,
      data: await this.trainerService.getTraineeNotes(trainerId, traineeId, courseId),
    };
  }

  @Post('trainees/:id/notes')
  async addTraineeNote(
    @CurrentUser('userId') trainerId: string,
    @Param('id') traineeId: string,
    @Body() body: { note: string; courseId?: string },
  ) {
    return {
      success: true,
      data: await this.trainerService.addTraineeNote(trainerId, traineeId, body.note, body.courseId),
    };
  }

  @Post('trainees/remind')
  async sendReminder(
    @CurrentUser('userId') trainerId: string,
    @Body()
    data: {
      traineeIds: string[];
      subject: string;
      message: string;
      channels: { email: boolean; inApp: boolean };
    },
  ) {
    return { success: true, data: await this.trainerService.sendReminder(trainerId, data) };
  }

  // 5. Course Book & Trainer Library
  @Get('library')
  async getLibrary(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Query() query: LibraryQueryDto,
  ) {
    return {
      success: true,
      data: await this.trainerService.getLibrary(trainerId, role, query),
    };
  }

  @Post('storage/stage')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 500 * 1024 * 1024 },
      fileFilter: (req, file, cb) => {
        const ext = extname(file.originalname).toLowerCase();
        if (!allowedExtRegex.test(ext)) {
          return cb(new BadRequestException(`Unsupported file extension: ${ext}`), false);
        }
        cb(null, true);
      },
    }),
  )
  async stageFile(
    @CurrentUser('userId') trainerId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file || !file.buffer) throw new BadRequestException('No file buffer provided');
    this.trainerService.validateFileSignature(file.buffer, file.originalname);
    const staged = await this.r2Storage.stageUpload(
      file.buffer,
      file.originalname,
      file.mimetype,
      trainerId,
    );
    return {
      success: true,
      data: {
        ...staged,
        originalName: file.originalname,
        mimeType: file.mimetype,
        previewUrl: `/api/v1/trainer/storage/object?key=${encodeURIComponent(staged.stagingKey)}`,
      },
    };
  }

  @Get('storage/object')
  async getStorageObject(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Query('key') key: string,
    @Query('materialId') materialId: string | undefined,
    @Res() res: any,
  ) {
    if (!key || key.includes('..')) {
      throw new BadRequestException('Invalid storage key');
    }
    const authorizedKey = await this.trainerService.verifyStorageObjectAccess(trainerId, role, key, materialId);
    const signed = await this.r2Storage.getSignedDownloadUrl(authorizedKey, 300);
    if (signed) {
      return res.redirect(signed);
    }
    const stream = await this.r2Storage.getObjectStream(authorizedKey);
    if (!stream) {
      throw new BadRequestException('Object not found');
    }
    stream.pipe(res);
  }

  @Post('library/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB limit
      fileFilter: (req, file, cb) => {
        const ext = extname(file.originalname).toLowerCase();
        if (!allowedExtRegex.test(ext)) {
          return cb(
            new BadRequestException(
              `Incompatible file extension "${ext}". Allowed: .pdf, .doc, .docx, .ppt, .pptx, .xls, .xlsx, .mp4, .mp3, .webm, .png, .jpg, .jpeg, .zip`,
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadLibraryFile(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
  ) {
    if (!file) {
      throw new BadRequestException('A valid file is required.');
    }
    return {
      success: true,
      data: await this.trainerService.uploadLibraryFile(trainerId, role, file, body),
    };
  }

  @Patch('library/:id')
  async updateLibraryItem(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Body() dto: UpdateLibraryItemDto,
  ) {
    return {
      success: true,
      data: await this.trainerService.updateLibraryItem(trainerId, role, id, dto),
    };
  }

  @Patch('library/:id/replace')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 500 * 1024 * 1024 },
      fileFilter: (req, file, cb) => {
        const ext = extname(file.originalname).toLowerCase();
        if (!allowedExtRegex.test(ext)) {
          return cb(new BadRequestException(`Incompatible file extension "${ext}".`), false);
        }
        cb(null, true);
      },
    }),
  )
  async replaceLibraryFile(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('A replacement file is required.');
    }
    return {
      success: true,
      data: await this.trainerService.replaceLibraryFile(trainerId, role, id, file),
    };
  }

  @Delete('library/:id')
  async deleteLibraryItem(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
  ) {
    return {
      success: true,
      data: await this.trainerService.deleteLibraryItem(trainerId, role, id),
    };
  }

  @Get('library/:id/download')
  async downloadLibraryItem(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const fileInfo: any = await this.trainerService.getLibraryFileForDownload(trainerId, role, id);
    if (fileInfo.stream) {
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileInfo.fileName)}"`);
      if (fileInfo.mimeType) res.setHeader('Content-Type', fileInfo.mimeType);
      return fileInfo.stream.pipe(res);
    }
    return res.download(fileInfo.filePath, fileInfo.fileName);
  }

  @Post('library/:id/view')
  async recordLibraryView(
    @CurrentUser('userId') trainerId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
  ) {
    return {
      success: true,
      data: await this.trainerService.recordLibraryView(trainerId, role, id),
    };
  }

  // Legacy Materials Aliases
  @Get('materials')
  async getMaterials(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.getMaterials(trainerId) };
  }

  @Post('materials/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: materialStorage,
      limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB limit
      fileFilter: (req, file, cb) => {
        const ext = extname(file.originalname).toLowerCase();
        if (!allowedExtRegex.test(ext)) {
          return cb(
            new BadRequestException(
              `Incompatible file extension "${ext}". Allowed: .pdf, .doc, .docx, .ppt, .pptx, .xls, .xlsx, .mp4, .webm, .png, .jpg, .jpeg`,
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadMaterial(
    @CurrentUser('userId') trainerId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
  ) {
    if (!file) {
      throw new BadRequestException('A valid material file is required.');
    }
    return {
      success: true,
      data: await this.trainerService.uploadMaterialFile(trainerId, file, body),
    };
  }

  @Post('materials')
  async createMaterial(@CurrentUser('userId') trainerId: string, @Body() data: any) {
    return { success: true, data: await this.trainerService.createMaterial(trainerId, data) };
  }

  @Delete('materials/:id')
  async deleteMaterial(@CurrentUser('userId') trainerId: string, @Param('id') id: string) {
    return { success: true, data: await this.trainerService.deleteMaterial(trainerId, id) };
  }

  // 6. Feedback
  @Get('feedback')
  async getFeedback(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.getFeedback(trainerId) };
  }

  @Post('feedback/:id/reply')
  async replyToFeedback(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
    @Body() data: { replyText: string; markAddressed: boolean },
  ) {
    return { success: true, data: await this.trainerService.replyToFeedback(trainerId, id, data) };
  }

  // 7. Notifications
  @Get('notifications')
  async getNotifications(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.getNotifications(trainerId) };
  }

  @Patch('notifications/:id/read')
  async markNotificationRead(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
  ) {
    return { success: true, data: await this.trainerService.markNotificationRead(trainerId, id) };
  }

  @Post('notifications/read-all')
  async markAllNotificationsRead(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.markAllNotificationsRead(trainerId) };
  }

  // 8. Profile & Onboarding
  @Get('categories')
  async getCategories() {
    return { success: true, data: await this.trainerService.getCourseCategories() };
  }

  @Get('onboarding')
  async getOnboardingState(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.getOnboardingState(trainerId) };
  }

  @Post('onboarding')
  async saveOnboarding(@CurrentUser('userId') trainerId: string, @Body() body: any) {
    return { success: true, data: await this.trainerService.saveOnboarding(trainerId, body) };
  }

  @Get('profile')
  async getProfile(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.getProfile(trainerId) };
  }

  @Patch('profile')
  async updateProfile(@CurrentUser('userId') trainerId: string, @Body() updates: any) {
    return { success: true, data: await this.trainerService.updateProfile(trainerId, updates) };
  }

  @Post('profile/competencies')
  async addCompetency(@CurrentUser('userId') trainerId: string, @Body('name') name: string) {
    return { success: true, data: await this.trainerService.addCompetency(trainerId, name) };
  }
}
