import {
  Controller,
  Get,
  Query,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

import { R2StorageService, R2_FREE_TIER_BYTES } from '../../storage/r2-storage.service';
import { PrismaService } from '../../database/prisma.service';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly r2Storage: R2StorageService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('storage/usage')
  async getStorageUsage() {
    const materials = await this.prisma.learningMaterial.findMany({
      select: { fileSize: true },
    });
    const totalFiles = materials.length;
    const usedBytes = materials.reduce((sum, m) => {
      const str = (m.fileSize || '').trim().toUpperCase();
      const num = parseFloat(str);
      if (isNaN(num)) return sum;
      if (str.includes('GB')) return sum + num * 1024 * 1024 * 1024;
      if (str.includes('MB')) return sum + num * 1024 * 1024;
      if (str.includes('KB')) return sum + num * 1024;
      return sum + num;
    }, 0);
    const freeAllowanceBytes = R2_FREE_TIER_BYTES;
    const remainingBytes = Math.max(0, freeAllowanceBytes - usedBytes);
    const usagePercent = Number(((usedBytes / freeAllowanceBytes) * 100).toFixed(2));
    const status =
      usagePercent >= 100
        ? 'EXHAUSTED'
        : usagePercent >= 90
        ? 'CRITICAL'
        : usagePercent >= 80
        ? 'WARNING'
        : 'OK';

    return {
      success: true,
      data: {
        provider: this.r2Storage.getProviderName(),
        usedBytes,
        totalFiles,
        freeAllowanceBytes,
        remainingBytes,
        usagePercent,
        status,
      },
    };
  }

  // 1. Announcements
  @Get('announcements')
  async getAnnouncements(@Query() query: any) {
    const hasQuery =
      query.page !== undefined ||
      query.limit !== undefined ||
      query.search !== undefined ||
      query.type !== undefined ||
      query.status !== undefined ||
      query.audience !== undefined ||
      query.priority !== undefined ||
      query.startDate !== undefined ||
      query.endDate !== undefined ||
      query.sortBy !== undefined;

    if (hasQuery) {
      const result = await this.adminService.getAnnouncementsPaginated(query);
      return { success: true, ...result };
    }
    return { success: true, data: await this.adminService.getAnnouncements() };
  }

  @Get('announcements/:id')
  async getAnnouncementById(@Param('id') id: string) {
    return { success: true, data: await this.adminService.getAnnouncementById(id) };
  }

  @Post('announcements')
  async createAnnouncement(@CurrentUser('userId') authorId: string, @Body() data: any) {
    return { success: true, data: await this.adminService.createAnnouncement(authorId, data) };
  }

  @Patch('announcements/:id')
  async updateAnnouncement(@Param('id') id: string, @Body() data: any) {
    return { success: true, data: await this.adminService.updateAnnouncement(id, data) };
  }

  @Delete('announcements/:id')
  async deleteAnnouncement(@Param('id') id: string) {
    return await this.adminService.deleteAnnouncement(id);
  }

  // 2. User Governance & Approvals
  @Get('users/pending')
  async getPendingApprovals() {
    return { success: true, data: await this.adminService.getPendingApprovals() };
  }

  @Get('users/:id/verification-summary')
  async getUserVerificationSummary(@Param('id') id: string) {
    return {
      success: true,
      data: await this.adminService.getUserVerificationSummary(id),
    };
  }

  @Get('users/rejected')
  async getRejectedUsers() {
    return { success: true, data: await this.adminService.getRejectedUsers() };
  }

  @Get('users/directory')
  async getUserDirectory() {
    return { success: true, data: await this.adminService.getUserDirectory() };
  }

  @Patch('users/:id/approve')
  async approveUser(@CurrentUser('userId') adminId: string, @Param('id') id: string) {
    return await this.adminService.approveUser(adminId, id);
  }

  @Post('users/:id/approval-email/retry')
  async retryApprovalEmail(@CurrentUser('userId') adminId: string, @Param('id') id: string) {
    return await this.adminService.retryApprovalEmail(adminId, id);
  }

  @Patch('users/:id/reject')
  async rejectUser(
    @CurrentUser('userId') adminId: string,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return await this.adminService.rejectUser(adminId, id, reason);
  }

  @Get('trainee-evidence/pending')
  async getPendingTraineeEvidence() {
    return { success: true, data: await this.adminService.getPendingTraineeEvidence() };
  }

  @Get('trainee-evidence/:id/download')
  async downloadTraineeEvidence(@Param('id') id: string, @Res() response: Response) {
    const evidence = await this.adminService.getTraineeEvidenceFile(id);
    const signedUrl = await this.r2Storage.getSignedDownloadUrl(evidence.fileUrl!, 300);
    if (!signedUrl) throw new BadRequestException('Trainee evidence file is unavailable in storage.');
    return response.redirect(signedUrl);
  }

  @Patch('trainee-evidence/:id/review')
  async reviewTraineeEvidence(@Param('id') id: string, @Body('status') status: 'VERIFIED' | 'REJECTED') {
    if (status !== 'VERIFIED' && status !== 'REJECTED') throw new BadRequestException('Status must be VERIFIED or REJECTED.');
    return { success: true, data: await this.adminService.reviewTraineeEvidence(id, status) };
  }

  @Patch('users/:id/role')
  async updateUserRole(
    @CurrentUser('userId') adminId: string,
    @Param('id') id: string,
    @Body('role') role: string,
  ) {
    return await this.adminService.updateUserRole(adminId, id, role);
  }

  // 3. Courses Management
  @Get('courses')
  async getCourses() {
    return { success: true, data: await this.adminService.getCourses() };
  }

  @Get('courses/:id')
  async getCourseDetails(@Param('id') id: string) {
    return { success: true, data: await this.adminService.getCourseDetails(id) };
  }

  @Post('courses')
  async createCourse(@CurrentUser('userId') authorId: string, @Body() data: any) {
    return await this.adminService.createCourse(authorId, data);
  }

  @Patch('courses/:id')
  async updateCourse(@Param('id') id: string, @Body() data: any) {
    return await this.adminService.updateCourse(id, data);
  }

  @Delete('courses/:id')
  async deleteCourse(@Param('id') id: string) {
    return await this.adminService.deleteCourse(id);
  }

  // 4. Trainers & Trainees Rosters
  @Get('trainers')
  async getTrainers() {
    return { success: true, data: await this.adminService.getTrainers() };
  }

  @Get('trainers/:id')
  async getTrainerDetails(@Param('id') id: string) {
    return { success: true, data: await this.adminService.getTrainerDetails(id) };
  }

  @Patch('trainers/:id')
  async updateTrainer(@Param('id') id: string, @Body() data: any) {
    return await this.adminService.updateTrainer(id, data);
  }

  @Delete('trainers/:id')
  async deleteTrainer(@Param('id') id: string) {
    return await this.adminService.deleteTrainer(id);
  }

  @Get('trainees')
  async getTrainees(@Query() query: any) {
    const hasQuery =
      query.page !== undefined ||
      query.limit !== undefined ||
      query.search !== undefined ||
      query.status !== undefined ||
      query.division !== undefined ||
      query.courseId !== undefined ||
      query.enrollmentStatus !== undefined ||
      query.sortBy !== undefined;

    if (hasQuery) {
      const result = await this.adminService.getTraineesPaginated(query);
      return { success: true, ...result };
    }
    return { success: true, data: await this.adminService.getTrainees() };
  }

  @Get('trainees/:id')
  async getTraineeDetails(@Param('id') id: string) {
    return { success: true, data: await this.adminService.getTraineeDetails(id) };
  }

  @Patch('trainees/:id')
  async updateTrainee(@Param('id') id: string, @Body() data: any) {
    return await this.adminService.updateTrainee(id, data);
  }

  @Delete('trainees/:id')
  async deleteTrainee(@Param('id') id: string) {
    return await this.adminService.deleteTrainee(id);
  }

  // 5. Competencies
  @Get('competencies')
  async getCompetencies() {
    return { success: true, data: await this.adminService.getCompetencies() };
  }

  @Post('competencies')
  async createCompetency(@Body() data: any) {
    return await this.adminService.createCompetency(data);
  }

  @Patch('competencies/:id')
  async updateCompetency(@Param('id') id: string, @Body() data: any) {
    return await this.adminService.updateCompetency(id, data);
  }

  @Delete('competencies/:id')
  async deleteCompetency(@Param('id') id: string) {
    return await this.adminService.deleteCompetency(id);
  }

  // 5b. Divisions
  @Post('divisions')
  async createDivision(@Body() data: any) {
    return await this.adminService.createDivision(data);
  }

  // 6. Settings
  @Get('settings')
  async getSettings() {
    return { success: true, data: await this.adminService.getSettings() };
  }

  @Patch('settings')
  async updateSettings(@Body() data: any) {
    return await this.adminService.updateSettings(data);
  }

  // 7. Dashboard & Analytics Aggregates
  @Get('dashboard/metrics')
  async getDashboardData(@Query() query: Record<string, string>) {
    return { success: true, data: await this.adminService.getDashboardData(query) };
  }

  // 8. Analytics Dedicated Endpoints
  @Get('analytics/overview')
  async getAnalyticsOverview(@Query() query: Record<string, string>) {
    return { success: true, data: await this.adminService.getAnalyticsOverview(query) };
  }

  @Get('analytics/enrollments')
  async getAnalyticsEnrollments(@Query() query: Record<string, string>) {
    return { success: true, data: await this.adminService.getAnalyticsEnrollments(query) };
  }

  @Get('analytics/assessments')
  async getAnalyticsAssessments(@Query() query: Record<string, string>) {
    return { success: true, data: await this.adminService.getAnalyticsAssessments(query) };
  }

  @Get('analytics/participation')
  async getAnalyticsParticipation(@Query() query: Record<string, string>) {
    return { success: true, data: await this.adminService.getAnalyticsParticipation(query) };
  }
}
