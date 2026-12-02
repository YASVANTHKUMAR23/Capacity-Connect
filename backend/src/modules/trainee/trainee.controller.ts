import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { TraineeService } from './trainee.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SubmitAssessmentDto } from './dto/trainee-assessment.dto';

@Controller('trainee')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.TRAINEE, Role.TRAINER, Role.ADMIN)
export class TraineeController {
  constructor(private readonly traineeService: TraineeService) {}

  @Get('courses')
  async getCourses(@CurrentUser('userId') userId: string) {
    return {
      success: true,
      data: await this.traineeService.getCourses(userId),
    };
  }

  @Post('courses/:id/enroll')
  async enrollCourse(
    @CurrentUser('userId') userId: string,
    @Param('id') courseId: string,
  ) {
    return {
      success: true,
      data: await this.traineeService.enrollCourse(userId, courseId),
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
  ) {
    return {
      success: true,
      data: await this.traineeService.getAssessmentResult(userId, assessmentId),
    };
  }

  @Get('library')
  async getLibrary(@CurrentUser('userId') userId: string) {
    return {
      success: true,
      data: await this.traineeService.getLibrary(userId),
    };
  }

  @Get('library/:id/download')
  async downloadLibraryItem(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const fileInfo = await this.traineeService.downloadLibraryItem(userId, role, id);
    res.download(fileInfo.filePath, fileInfo.fileName);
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
