import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { TrainerService } from './trainer.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('trainer')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.TRAINER, Role.ADMIN)
export class TrainerController {
  constructor(private readonly trainerService: TrainerService) {}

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
  async createCourse(@CurrentUser('userId') trainerId: string, @Body() data: any) {
    return { success: true, data: await this.trainerService.createCourse(trainerId, data) };
  }

  @Patch('courses/:id')
  async updateCourse(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
    @Body() updates: any,
  ) {
    return { success: true, data: await this.trainerService.updateCourse(trainerId, id, updates) };
  }

  @Post('courses/:id/modules')
  async addModuleToCourse(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
    @Body() moduleData: any,
  ) {
    return {
      success: true,
      data: await this.trainerService.addModuleToCourse(trainerId, id, moduleData),
    };
  }

  @Patch('modules/:id')
  async updateModule(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
    @Body() updates: any,
  ) {
    return {
      success: true,
      data: await this.trainerService.updateModule(trainerId, id, updates),
    };
  }

  @Delete('modules/:id')
  async deleteModule(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
  ) {
    return await this.trainerService.deleteModule(trainerId, id);
  }

  @Post('modules/:id/lessons')
  async addLessonToModule(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
    @Body() lessonData: any,
  ) {
    return {
      success: true,
      data: await this.trainerService.addLessonToModule(trainerId, id, lessonData),
    };
  }

  @Patch('lessons/:id')
  async updateLesson(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
    @Body() updates: any,
  ) {
    return {
      success: true,
      data: await this.trainerService.updateLesson(trainerId, id, updates),
    };
  }

  @Delete('lessons/:id')
  async deleteLesson(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
  ) {
    return await this.trainerService.deleteLesson(trainerId, id);
  }

  @Post('courses/:id/modules/reorder')
  async reorderModules(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
    @Body('moduleIds') moduleIds: string[],
  ) {
    return await this.trainerService.reorderModules(trainerId, id, moduleIds);
  }

  @Post('modules/:id/lessons/reorder')
  async reorderLessons(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
    @Body('lessonIds') lessonIds: string[],
  ) {
    return await this.trainerService.reorderLessons(trainerId, id, lessonIds);
  }

  // 3. Assessments
  @Get('assessments')
  async getAssessments(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.getAssessments(trainerId) };
  }

  @Post('assessments')
  async createAssessment(@CurrentUser('userId') trainerId: string, @Body() data: any) {
    return { success: true, data: await this.trainerService.createAssessment(trainerId, data) };
  }

  @Patch('assessments/:id')
  async updateAssessment(
    @CurrentUser('userId') trainerId: string,
    @Param('id') id: string,
    @Body() updates: any,
  ) {
    return {
      success: true,
      data: await this.trainerService.updateAssessment(trainerId, id, updates),
    };
  }

  @Delete('assessments/:id')
  async deleteAssessment(@CurrentUser('userId') trainerId: string, @Param('id') id: string) {
    return { success: true, data: await this.trainerService.deleteAssessment(trainerId, id) };
  }

  // 4. Trainees
  @Get('trainees')
  async getTrainees(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.getTrainees(trainerId) };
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

  // 5. Materials / Library
  @Get('materials')
  async getMaterials(@CurrentUser('userId') trainerId: string) {
    return { success: true, data: await this.trainerService.getMaterials(trainerId) };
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

  // 8. Profile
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
