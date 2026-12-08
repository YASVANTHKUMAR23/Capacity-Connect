import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AnalyticsEngineService } from '../analytics-engine/analytics-engine.service';
import { AnalyticsFilterParams } from '../analytics-engine/analytics.types';
import { RedisService } from '../redis/redis.service';
import { EventsService } from '../events/events.service';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../email/email.service';
import { Role, AccountStatus, CourseStatus, CourseLevel, AnnouncementStatus, CertificateReviewStatus, EmailDeliveryStatus } from '@prisma/client';
import { AuditEventType } from '../../common/interfaces/auth.interface';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
    @Optional() private readonly analyticsEngine?: AnalyticsEngineService,
  ) {}

  // ---------------------------------------------------------------------------
  // 1. ANNOUNCEMENTS CRUD
  // ---------------------------------------------------------------------------
  private async syncAnnouncementLifecycle() {
    const now = new Date();
    await this.prisma.announcement.updateMany({
      where: {
        status: AnnouncementStatus.SCHEDULED,
        publishAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      data: { status: AnnouncementStatus.PUBLISHED },
    });
    await this.prisma.announcement.updateMany({
      where: {
        status: { in: [AnnouncementStatus.PUBLISHED, AnnouncementStatus.SCHEDULED] },
        expiresAt: { lte: now },
      },
      data: { status: AnnouncementStatus.EXPIRED, isPinned: false },
    });
  }

  private mapAnnouncement(a: any) {
    const statusMap: Record<AnnouncementStatus, string> = {
      [AnnouncementStatus.PUBLISHED]: 'Published',
      [AnnouncementStatus.DRAFT]: 'Draft',
      [AnnouncementStatus.SCHEDULED]: 'Scheduled',
      [AnnouncementStatus.EXPIRED]: 'Expired',
      [AnnouncementStatus.ARCHIVED]: 'Archived',
    };
    return {
      id: a.id,
      title: a.title,
      shortDescription: a.shortDescription || '',
      type: a.type,
      status: statusMap[a.status as AnnouncementStatus] || 'Published',
      priority: a.priority || 'Normal',
      date: a.date,
      message: a.message,
      publishOn: a.publishOn || a.date,
      publishAt: a.publishAt ? a.publishAt.toISOString() : undefined,
      expiresAt: a.expiresAt ? a.expiresAt.toISOString() : undefined,
      isPinned: a.isPinned,
      bannerOrder: a.bannerOrder ?? 0,
      bannerStartAt: a.bannerStartAt ? a.bannerStartAt.toISOString() : undefined,
      bannerEndAt: a.bannerEndAt ? a.bannerEndAt.toISOString() : undefined,
      imageUrl: a.imageUrl || undefined,
      externalUrl: a.externalUrl || undefined,
      audiences: (a.audiences || []).map((aud: any) => ({
        audienceType: aud.audienceType,
        divisionName: aud.divisionName || undefined,
      })),
    };
  }

  async getAnnouncements() {
    await this.syncAnnouncementLifecycle();
    const list = await this.prisma.announcement.findMany({
      include: { audiences: true },
      orderBy: [{ isPinned: 'desc' }, { bannerOrder: 'asc' }, { createdAt: 'desc' }],
    });

    return list.map((a) => this.mapAnnouncement(a));
  }

  async getAnnouncementsPaginated(query: any) {
    await this.syncAnnouncementLifecycle();
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 5, 1), 5);

    const where: any = {};
    if (query.search && String(query.search).trim()) {
      const q = String(query.search).trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { shortDescription: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (query.type && query.type !== 'All') {
      where.type = query.type;
    }
    if (query.priority && query.priority !== 'All') {
      where.priority = query.priority;
    }
    if (query.status && query.status !== 'All') {
      const statusLookup: Record<string, AnnouncementStatus> = {
        Published: AnnouncementStatus.PUBLISHED,
        Draft: AnnouncementStatus.DRAFT,
        Scheduled: AnnouncementStatus.SCHEDULED,
        Expired: AnnouncementStatus.EXPIRED,
        Archived: AnnouncementStatus.ARCHIVED,
      };
      if (statusLookup[query.status]) {
        where.status = statusLookup[query.status];
      }
    }
    if (query.audience && query.audience !== 'All') {
      where.audiences = {
        some: {
          audienceType: query.audience,
        },
      };
    }
    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt.gte = new Date(query.startDate);
      if (query.endDate) where.createdAt.lte = new Date(query.endDate);
    }

    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
    let orderBy: any[] = [{ createdAt: sortOrder }, { id: 'asc' }];
    if (query.sortBy === 'publishAt') {
      orderBy = [{ publishAt: sortOrder }, { createdAt: sortOrder }, { id: 'asc' }];
    } else if (query.sortBy === 'priority') {
      orderBy = [{ priority: sortOrder }, { createdAt: 'desc' }, { id: 'asc' }];
    }

    const [totalRecords, items] = await this.prisma.$transaction([
      this.prisma.announcement.count({ where }),
      this.prisma.announcement.findMany({
        where,
        include: { audiences: true },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const totalPages = Math.max(Math.ceil(totalRecords / limit), 1);
    return {
      data: items.map((a) => this.mapAnnouncement(a)),
      pagination: {
        page,
        limit,
        totalRecords,
        totalPages,
      },
    };
  }

  async getAnnouncementById(id: string) {
    await this.syncAnnouncementLifecycle();
    const ann = await this.prisma.announcement.findUnique({
      where: { id },
      include: { audiences: true },
    });
    if (!ann) throw new NotFoundException('Announcement not found');
    return this.mapAnnouncement(ann);
  }

  async getPendingTraineeEvidence() {
    return this.prisma.profileEvidence.findMany({
      where: { verificationStatus: CertificateReviewStatus.PENDING },
      include: { user: { select: { id: true, fullName: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async getTraineeEvidenceFile(evidenceId: string) {
    const evidence = await this.prisma.profileEvidence.findUnique({
      where: { id: evidenceId }, select: { id: true, fileName: true, fileUrl: true },
    });
    if (!evidence?.fileUrl) throw new NotFoundException('Trainee evidence file not found.');
    return evidence;
  }

  async reviewTraineeEvidence(evidenceId: string, status: 'VERIFIED' | 'REJECTED') {
    const evidence = await this.prisma.profileEvidence.findUnique({ where: { id: evidenceId } });
    if (!evidence) throw new NotFoundException('Trainee evidence not found.');
    const updated = await this.prisma.profileEvidence.update({
      where: { id: evidenceId },
      data: { verificationStatus: status, isVerified: status === CertificateReviewStatus.VERIFIED },
    });
    return { id: updated.id, verificationStatus: updated.verificationStatus };
  }

  async createAnnouncement(authorId: string, data: any) {
    let status: AnnouncementStatus = AnnouncementStatus.PUBLISHED;
    if (data.status === 'Draft') status = AnnouncementStatus.DRAFT;
    if (data.status === 'Archived') status = AnnouncementStatus.ARCHIVED;

    const ann = await this.prisma.announcement.create({
      data: {
        authorId,
        title: data.title,
        message: data.message,
        type: data.type || 'Announcement',
        status,
        date: data.date || 'Today',
        publishOn: data.publishOn || 'Today',
        isPinned: Boolean(data.isPinned),
        imageUrl: data.imageUrl,
      },
    });

    return {
      id: ann.id,
      title: ann.title,
      type: ann.type,
      status: ann.status === AnnouncementStatus.PUBLISHED ? 'Published' : 'Draft',
      date: ann.date,
      message: ann.message,
      publishOn: ann.publishOn,
      isPinned: ann.isPinned,
      imageUrl: ann.imageUrl,
    };
  }

  async updateAnnouncement(id: string, data: any) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Announcement not found');

    let status = existing.status;
    if (data.status === 'Published') status = AnnouncementStatus.PUBLISHED;
    if (data.status === 'Draft') status = AnnouncementStatus.DRAFT;
    if (data.status === 'Archived') status = AnnouncementStatus.ARCHIVED;

    const updated = await this.prisma.announcement.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.message !== undefined ? { message: data.message } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.status !== undefined ? { status } : {}),
        ...(data.date !== undefined ? { date: data.date } : {}),
        ...(data.publishOn !== undefined ? { publishOn: data.publishOn } : {}),
        ...(data.isPinned !== undefined ? { isPinned: Boolean(data.isPinned) } : {}),
        ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl } : {}),
      },
    });

    return {
      id: updated.id,
      title: updated.title,
      type: updated.type,
      status: updated.status === AnnouncementStatus.PUBLISHED ? 'Published' : 'Draft',
      date: updated.date,
      message: updated.message,
      publishOn: updated.publishOn,
      isPinned: updated.isPinned,
      imageUrl: updated.imageUrl,
    };
  }

  async deleteAnnouncement(id: string) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Announcement not found');

    await this.prisma.announcement.delete({ where: { id } });
    return { success: true, id };
  }

  // ---------------------------------------------------------------------------
  // 2. USER GOVERNANCE & APPROVALS CRUD
  // ---------------------------------------------------------------------------
  async getPendingApprovals() {
    const users = await this.prisma.user.findMany({
      where: { accountStatus: AccountStatus.PENDING_APPROVAL },
      include: {
        profile: { include: { division: true } },
        digiLockerConnection: {
          select: {
            status: true,
            consentStatus: true,
            providerName: true,
            connectedAt: true,
          },
        },
        verificationReports: {
          orderBy: { verifiedAt: 'desc' },
          take: 1,
          select: {
            id: true,
            status: true,
            summary: true,
            issuerRecordPresent: true,
            revocationStatus: true,
            verifiedAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return users.map((u) => {
      const parts = u.fullName.split(' ');
      const initials = (parts[0]?.[0] || 'U') + (parts[1]?.[0] || '');
      const colors = ['bg-rose-100 text-rose-800', 'bg-purple-100 text-purple-800', 'bg-amber-100 text-amber-800', 'bg-orange-100 text-orange-800'];
      const avatarBg = colors[Math.abs(u.id.charCodeAt(0)) % colors.length];
      const latestReport = u.verificationReports?.[0] || null;

      return {
        id: u.id,
        name: u.fullName,
        email: u.email,
        division: u.profile?.division?.name || u.organization || 'General Division',
        roleRequested: u.role === Role.TRAINER ? 'Trainer' : 'Trainee',
        submitted: 'Pending review',
        initials,
        avatarBg,
        digiLockerStatus: u.digiLockerConnection?.status || 'NOT_CONNECTED',
        verificationStatus: latestReport?.status || null,
        latestVerificationReportId: latestReport?.id || null,
      };
    });
  }

  async getUserVerificationSummary(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: { include: { division: true } },
        evidences: { orderBy: { createdAt: 'desc' } },
        digiLockerConnection: {
          select: {
            id: true,
            status: true,
            providerSubject: true,
            providerName: true,
            providerEmail: true,
            grantedScopes: true,
            consentStatus: true,
            connectedAt: true,
            revokedAt: true,
            lastError: true,
          },
        },
        digiLockerDocuments: {
          orderBy: [{ isSelected: 'desc' }, { createdAt: 'desc' }],
          select: {
            id: true,
            providerUri: true,
            certificateId: true,
            name: true,
            doctype: true,
            issuerId: true,
            issuerName: true,
            issueDate: true,
            providerStatus: true,
            isSelected: true,
            pdfStorageKey: true,
            xmlContent: true,
            retrievedAt: true,
          },
        },
        verificationReports: {
          orderBy: { verifiedAt: 'desc' },
          take: 5,
          include: { fieldResults: true },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      evidences: user.evidences.map((e) => ({
        id: e.id,
        fileName: e.fileName,
        provider: e.provider,
        year: e.year,
        verificationStatus: e.verificationStatus,
        createdAt: e.createdAt.toISOString(),
      })),
      digiLockerConnection: user.digiLockerConnection || null,
      digiLockerDocuments: user.digiLockerDocuments.map((d) => ({
        id: d.id,
        providerUri: d.providerUri,
        certificateId: d.certificateId,
        name: d.name,
        doctype: d.doctype,
        issuerId: d.issuerId,
        issuerName: d.issuerName,
        issueDate: d.issueDate,
        providerStatus: d.providerStatus,
        isSelected: d.isSelected,
        hasPdf: Boolean(d.pdfStorageKey),
        hasXml: Boolean(d.xmlContent),
        retrievedAt: d.retrievedAt?.toISOString() || null,
      })),
      latestReport: user.verificationReports[0] || null,
      reports: user.verificationReports,
    };
  }

  async getRejectedUsers() {
    const users = await this.prisma.user.findMany({
      where: { accountStatus: AccountStatus.REJECTED },
      include: {
        profile: { include: { division: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return users.map((u) => ({
      id: u.id,
      name: u.fullName,
      email: u.email,
      division: u.profile?.division?.name || u.organization || 'General Division',
      roleRequested: (u.role === Role.TRAINER ? 'Trainer' : 'Trainee') as 'Trainer' | 'Trainee',
      rejectedDate: new Date(u.updatedAt).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }),
      reason: 'Official IMD / MoES domain verification requirements not met.',
    }));
  }

  async getUserDirectory() {
    const users = await this.prisma.user.findMany({
      include: {
        profile: { include: { division: true } },
        emailDeliveries: {
          where: { eventType: 'USER_APPROVED' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return users.map((u) => {
      const parts = u.fullName.split(' ');
      const initials = (parts[0]?.[0] || 'U') + (parts[1]?.[0] || '');
      const colors = ['bg-indigo-100 text-indigo-800', 'bg-emerald-100 text-emerald-800', 'bg-purple-100 text-purple-800', 'bg-amber-100 text-amber-800', 'bg-blue-100 text-blue-800'];
      const avatarBg = colors[Math.abs(u.id.charCodeAt(0)) % colors.length];

      let roleDisplay = 'Trainee';
      if (u.role === Role.ADMIN) roleDisplay = 'Admin';
      if (u.role === Role.TRAINER) roleDisplay = 'Trainer';

      let statusDisplay = 'Pending';
      if (u.accountStatus === AccountStatus.ACTIVE) statusDisplay = 'Active';
      if (u.accountStatus === AccountStatus.REJECTED) statusDisplay = 'Inactive';
      if (u.accountStatus === AccountStatus.SUSPENDED || u.accountStatus === AccountStatus.PENDING_APPROVAL) statusDisplay = 'Pending';

      const approvalDelivery = u.emailDeliveries?.[0];
      return {
        id: u.id,
        name: u.fullName,
        email: u.email,
        role: roleDisplay,
        status: statusDisplay,
        approvalEmailStatus: approvalDelivery?.status ?? null,
        approvalEmailError: approvalDelivery?.lastError ?? null,
        joined: new Date(u.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        initials,
        avatarBg,
      };
    });
  }

  private async dispatchApprovalEmail(user: { id: string; email: string; fullName: string; role: Role }) {
    const result =
      user.role === Role.TRAINER
        ? await this.emailService.sendTrainerApprovalEmail(user.email, user.fullName)
        : await this.emailService.sendTraineeApprovalEmail(user.email, user.fullName);

    if (result.sent) {
      await this.prisma.emailDelivery.update({
        where: { userId_eventType: { userId: user.id, eventType: 'USER_APPROVED' } },
        data: {
          status: EmailDeliveryStatus.SENT,
          sentAt: new Date(),
          lastError: null,
        },
      });
      return {
        emailSent: true,
        emailDeliveryStatus: EmailDeliveryStatus.SENT,
        message: 'User approved and notification email sent.',
      };
    }

    const errorMessage = result.error || 'Failed to send approval email';
    await this.prisma.emailDelivery.update({
      where: { userId_eventType: { userId: user.id, eventType: 'USER_APPROVED' } },
      data: {
        status: EmailDeliveryStatus.FAILED,
        lastError: errorMessage,
      },
    });
    return {
      emailSent: false,
      emailDeliveryStatus: EmailDeliveryStatus.FAILED,
      message: `User approved, but approval email could not be sent: ${errorMessage}`,
    };
  }

  async approveUser(adminId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    if (user.accountStatus !== AccountStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Only users with PENDING_APPROVAL status can be approved');
    }
    if (!user.emailVerifiedAt) {
      throw new BadRequestException('User email must be verified before approval');
    }
    if (user.role !== Role.TRAINER && user.role !== Role.TRAINEE) {
      throw new BadRequestException('Only TRAINER and TRAINEE roles are supported for approval');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.user.updateMany({
        where: { id: userId, accountStatus: AccountStatus.PENDING_APPROVAL },
        data: { accountStatus: AccountStatus.ACTIVE },
      });
      if (claim.count === 0) {
        throw new BadRequestException('User is no longer pending approval');
      }

      const updatedUser = await tx.user.findUniqueOrThrow({ where: { id: userId } });

      await tx.emailDelivery.upsert({
        where: { userId_eventType: { userId, eventType: 'USER_APPROVED' } },
        create: {
          userId,
          eventType: 'USER_APPROVED',
          status: EmailDeliveryStatus.PROCESSING,
          attemptCount: 1,
        },
        update: {
          status: EmailDeliveryStatus.PROCESSING,
          attemptCount: { increment: 1 },
          lastError: null,
        },
      });

      return updatedUser;
    });

    await this.auditService.logEvent({
      userId: adminId,
      eventType: AuditEventType.SESSION_REVOCATION,
      metadata: { action: 'USER_APPROVED', targetUserId: userId, targetEmail: user.email },
    });

    const emailResult = await this.dispatchApprovalEmail(updated);

    return {
      success: true,
      user: updated,
      ...emailResult,
    };
  }

  async retryApprovalEmail(adminId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new BadRequestException('Approval email can only be retried for ACTIVE users');
    }
    if (!user.emailVerifiedAt) {
      throw new BadRequestException('User email is not verified');
    }
    if (user.role !== Role.TRAINER && user.role !== Role.TRAINEE) {
      throw new BadRequestException('Only TRAINER and TRAINEE roles are supported');
    }

    const staleThreshold = new Date(Date.now() - 5 * 60 * 1000);
    const existing = await this.prisma.emailDelivery.findUnique({
      where: { userId_eventType: { userId, eventType: 'USER_APPROVED' } },
    });

    if (existing?.status === EmailDeliveryStatus.SENT) {
      return {
        success: true,
        emailSent: true,
        emailDeliveryStatus: EmailDeliveryStatus.SENT,
        message: 'Approval email was already delivered.',
      };
    }

    if (!existing) {
      await this.prisma.emailDelivery.create({
        data: {
          userId,
          eventType: 'USER_APPROVED',
          status: EmailDeliveryStatus.PROCESSING,
          attemptCount: 1,
        },
      });
    } else {
      const claimed = await this.prisma.emailDelivery.updateMany({
        where: {
          userId,
          eventType: 'USER_APPROVED',
          OR: [
            { status: EmailDeliveryStatus.FAILED },
            { status: EmailDeliveryStatus.PENDING },
            { status: EmailDeliveryStatus.PROCESSING, updatedAt: { lt: staleThreshold } },
          ],
        },
        data: {
          status: EmailDeliveryStatus.PROCESSING,
          attemptCount: { increment: 1 },
          lastError: null,
        },
      });

      if (claimed.count === 0) {
        throw new BadRequestException('Approval email delivery is already in progress');
      }
    }

    await this.auditService.logEvent({
      userId: adminId,
      eventType: AuditEventType.SESSION_REVOCATION,
      metadata: { action: 'USER_APPROVAL_EMAIL_RETRY', targetUserId: userId, targetEmail: user.email },
    });

    const emailResult = await this.dispatchApprovalEmail(user);

    return {
      success: true,
      ...emailResult,
    };
  }

  async rejectUser(adminId: string, userId: string, reason?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { accountStatus: AccountStatus.REJECTED },
    });

    await this.auditService.logEvent({
      userId: adminId,
      eventType: AuditEventType.SESSION_REVOCATION,
      metadata: { action: 'USER_REJECTED', targetUserId: userId, targetEmail: user.email, reason },
    });

    return { success: true, user: updated, reason };
  }

  async updateUserRole(adminId: string, userId: string, role: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    let prismaRole: Role = Role.TRAINEE;
    if (role.toLowerCase() === 'trainer') prismaRole = Role.TRAINER;
    if (role.toLowerCase() === 'admin') prismaRole = Role.ADMIN;

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { role: prismaRole },
    });

    await this.auditService.logEvent({
      userId: adminId,
      eventType: AuditEventType.SESSION_REVOCATION,
      metadata: { action: 'USER_ROLE_CHANGED', targetUserId: userId, newRole: prismaRole },
    });

    return { success: true, user: updated };
  }

  // ---------------------------------------------------------------------------
  // 3. COURSES MANAGEMENT CRUD
  // ---------------------------------------------------------------------------
  async deleteTrainee(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Trainee not found');
    if (user.role !== Role.TRAINEE) {
      throw new BadRequestException('Selected user is not a trainee.');
    }
    if (!user.email) {
      throw new BadRequestException('Trainee does not have a registered email address.');
    }

    await this.emailService.sendTraineeDeletedEmail(user.email, user.fullName);

    await this.prisma.user.update({
      where: { id },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });

    return {
      success: true,
      emailSent: true,
      message: 'Trainee deletion completed and email accepted by SMTP.',
    };
  }

  async getCourses() {
    const courses = await this.prisma.course.findMany({
      include: {
        category: true,
        trainers: { include: { user: true } },
        enrollments: true,
        modules: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return courses.map((c) => {
      const primaryTrainer = c.trainers[0]?.user?.fullName || 'Senior Instructor';
      const enrolledCount = c.enrollments.length;
      const completedCount = c.enrollments.filter((e) => e.completionPercentage >= 100).length;
      const completionRate = enrolledCount > 0 ? Math.round((completedCount / enrolledCount) * 100) : 0;

      const initials = c.title
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase() || 'CT';
      const colors = [
        'bg-amber-100 text-amber-800',
        'bg-purple-100 text-purple-800',
        'bg-blue-100 text-blue-800',
        'bg-rose-100 text-rose-800',
        'bg-indigo-100 text-indigo-800',
        'bg-emerald-100 text-emerald-800',
      ];
      const avatarBg = colors[Math.abs(c.id.charCodeAt(0)) % colors.length];

      return {
        id: c.id,
        code: c.code,
        title: c.title,
        category: c.category?.name || 'General',
        trainer: primaryTrainer,
        enrolled: enrolledCount,
        completed: completedCount,
        completion: completionRate,
        deadline: c.deadline || 'No deadline',
        status:
          c.status === CourseStatus.ACTIVE
            ? 'Active'
            : c.status === CourseStatus.DRAFT
            ? 'Draft'
            : c.status === CourseStatus.ARCHIVED
            ? 'Archived'
            : 'Inactive',
        initials,
        avatarBg,
      };
    });
  }

  async getCourseDetails(courseId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: {
        category: true,
        author: { select: { fullName: true } },
        trainers: { include: { user: { select: { fullName: true } } } },
        modules: {
          orderBy: { sequenceNumber: 'asc' },
          include: {
            lessons: {
              orderBy: { sequenceNumber: 'asc' },
            },
          },
        },
        materials: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!course) throw new NotFoundException(`Course ${courseId} not found.`);

    const trainerName =
      course.trainers[0]?.user?.fullName || course.author?.fullName || 'Senior Instructor';
    const statusLabel =
      course.status === 'ACTIVE' ? 'Active' : course.status === 'INACTIVE' ? 'Inactive' : 'Draft';

    return {
      id: course.id,
      code: course.code,
      title: course.title,
      description: course.description,
      subject: course.category?.name || 'General',
      trainer: trainerName,
      institution: course.institution,
      imageUrl: course.imageUrl,
      level: course.level,
      duration: course.duration,
      status: statusLabel,
      modules: course.modules.map((module) => ({
        id: module.id,
        title: module.title,
        description: module.description,
        sequenceNumber: module.sequenceNumber,
        lessons: module.lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          description: lesson.description,
          type: lesson.contentType,
          contentUrl: lesson.contentUrl,
          durationMinutes: lesson.durationMinutes,
          sequenceNumber: lesson.sequenceNumber,
        })),
      })),
      materials: course.materials.map((material) => ({
        id: material.id,
        moduleId: material.moduleId,
        title: material.title,
        description: material.description,
        collection: material.collection,
        fileName: material.fileName,
        fileFormat: material.fileFormat,
        fileSize: material.fileSize,
      })),
    };
  }

  async createCourse(authorId: string, data: any) {
    let category = await this.prisma.courseCategory.findFirst({
      where: data.category ? { name: data.category } : undefined,
    });
    if (!category) {
      category = await this.prisma.courseCategory.findFirst();
    }
    if (!category) {
      category = await this.prisma.courseCategory.create({
        data: {
          name: data.category || 'General Meteorology',
          code: 'MET-GEN',
        },
      });
    }

    let level: CourseLevel = CourseLevel.INTERMEDIATE;
    if (data.level) {
      const up = data.level.toUpperCase();
      if (up === 'BEGINNER') level = CourseLevel.BEGINNER;
      if (up === 'ADVANCED') level = CourseLevel.ADVANCED;
    }

    const code = data.code || `MET-${Math.floor(100 + Math.random() * 900)}`;
    const created = await this.prisma.course.create({
      data: {
        code,
        title: data.title || 'New Meteorology Course',
        description: data.description || 'Comprehensive training module.',
        categoryId: category.id,
        authorId: authorId,
        institution: 'India Meteorological Department',
        level,
        duration: data.duration || '4 Weeks',
        status: data.status === 'Inactive' ? CourseStatus.INACTIVE : CourseStatus.ACTIVE,
        deadline: data.deadline || '30 Dec 2026',
      },
      include: {
        category: true,
      },
    });

    return { success: true, course: created };
  }

  async deleteCourse(id: string) {
    const course = await this.prisma.course.findUnique({ where: { id } });
    if (!course) throw new NotFoundException('Course not found');

    await this.prisma.courseTrainer.deleteMany({ where: { courseId: id } });
    await this.prisma.courseEnrollment.deleteMany({ where: { courseId: id } });
    await this.prisma.course.delete({ where: { id } });

    return { success: true, id };
  }

  async updateCourse(id: string, data: any) {
    const course = await this.prisma.course.findUnique({ where: { id } });
    if (!course) throw new NotFoundException('Course not found');

    let status = course.status;
    if (data.status === 'Active') status = CourseStatus.ACTIVE;
    if (data.status === 'Inactive') status = CourseStatus.INACTIVE;
    if (data.status === 'Draft') status = CourseStatus.DRAFT;
    if (data.status === 'Archived') status = CourseStatus.ARCHIVED;

    const updated = await this.prisma.course.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.status !== undefined ? { status } : {}),
        ...(data.deadline !== undefined ? { deadline: data.deadline } : {}),
      },
    });

    return { success: true, course: updated };
  }

  // ---------------------------------------------------------------------------
  // 4. TRAINERS & TRAINEES ROSTERS
  // ---------------------------------------------------------------------------
  async getTrainerDetails(id: string) {
    const tr = await this.prisma.user.findUnique({
      where: { id },
      include: {
        trainerProfile: true,
      },
    });
    if (!tr || tr.role !== Role.TRAINER) {
      throw new NotFoundException('Trainer not found');
    }

    const assigned = await this.prisma.courseTrainer.findMany({
      where: { userId: id },
      include: {
        course: {
          include: {
            category: true,
            enrollments: true,
          },
        },
      },
    });

    const courses = assigned.map((ca) => {
      const enrollments = ca.course?.enrollments || [];
      const activeEnrollments = enrollments.filter((e) => e.status !== 'DROPPED');
      const completed = activeEnrollments.filter((e) => e.status === 'COMPLETED').length;
      const avgCompletion =
        activeEnrollments.length > 0
          ? Math.round(
              activeEnrollments.reduce((sum, e) => sum + e.completionPercentage, 0) /
                activeEnrollments.length
            )
          : 0;
      return {
        id: ca.course?.id || ca.courseId,
        title: ca.course?.title || 'Untitled Course',
        category: ca.course?.category?.name || 'General',
        status: ca.course?.status || 'ACTIVE',
        enrolledCount: activeEnrollments.length,
        completedCount: completed,
        avgCompletion,
      };
    });

    const totalTrainees = courses.reduce((sum, c) => sum + c.enrolledCount, 0);
    const avgCourseCompletion =
      courses.length > 0
        ? Math.round(courses.reduce((sum, c) => sum + c.avgCompletion, 0) / courses.length)
        : 0;

    return {
      id: tr.id,
      name: tr.fullName,
      email: tr.email,
      division: tr.trainerProfile?.division || 'General',
      specialization: tr.trainerProfile?.specialization || 'General Meteorology',
      roleTitle: tr.trainerProfile?.roleTitle || 'Trainer / Specialist',
      status: tr.accountStatus === AccountStatus.ACTIVE ? 'Active' : 'Inactive',
      joinedAt: tr.createdAt.toISOString(),
      lastLoginAt: tr.lastLoginAt ? tr.lastLoginAt.toISOString() : null,
      summary: {
        totalCourses: courses.length,
        totalTrainees,
        avgCourseCompletion,
      },
      courses,
    };
  }

  async getTrainers() {
    const trainers = await this.prisma.user.findMany({
      where: { role: Role.TRAINER },
      include: {
        trainerProfile: true,
        assignedCourses: {
          include: {
            course: {
              include: { enrollments: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return trainers.map((t) => {
      const parts = t.fullName.split(' ');
      const initials = (parts[0]?.[0] || 'T') + (parts[1]?.[0] || 'R');
      const coursesCount = t.assignedCourses.length;

      const uniqueTraineeIds = new Set<string>();
      t.assignedCourses.forEach((ac) => {
        ac.course.enrollments.forEach((e) => uniqueTraineeIds.add(e.userId));
      });

      const lastActiveDate = t.lastLoginAt || t.updatedAt;
      const lastActiveStr = lastActiveDate
        ? new Date(lastActiveDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
        : 'Active';

      const colors = [
        'bg-amber-100 text-amber-800',
        'bg-purple-100 text-purple-800',
        'bg-blue-100 text-blue-800',
        'bg-rose-100 text-rose-800',
        'bg-emerald-100 text-emerald-800',
      ];
      const avatarBg = colors[Math.abs(t.id.charCodeAt(0)) % colors.length];

      return {
        id: t.id,
        name: t.fullName,
        email: t.email,
        expertise: t.trainerProfile?.specialization || 'Meteorological Science',
        division: t.trainerProfile?.division || 'General Division',
        coursesCount,
        traineesCount: uniqueTraineeIds.size,
        lastActive: lastActiveStr,
        status: t.accountStatus === AccountStatus.ACTIVE ? 'Active' : 'Inactive',
        initials,
        avatarBg,
      };
    });
  }

  async updateTrainer(id: string, data: any) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Trainer not found');

    let emailSent = false;
    let statusMessage = 'Trainer updated successfully.';

    if (data.status !== undefined) {
      const isActivating = data.status === 'Active';
      const targetStatus = isActivating ? AccountStatus.ACTIVE : AccountStatus.SUSPENDED;
      const statusChanged = user.accountStatus !== targetStatus;

      if (statusChanged) {
        await this.prisma.user.update({
          where: { id },
          data: { accountStatus: targetStatus },
        });

        if (user.email) {
          try {
            emailSent = isActivating
              ? await this.emailService.sendTrainerActivatedEmail(user.email, user.fullName)
              : await this.emailService.sendTrainerDeactivatedEmail(user.email, user.fullName);
            statusMessage = isActivating
              ? 'Trainer activated successfully. Activation email accepted by the SMTP server.'
              : 'Trainer deactivated successfully. Deactivation email accepted by the SMTP server.';
          } catch {
            emailSent = false;
            statusMessage =
              'Trainer status updated, but the email notification could not be sent.';
          }
        }
      }
    }

    if (data.division !== undefined || data.expertise !== undefined) {
      await this.prisma.trainerProfile.upsert({
        where: { userId: id },
        create: {
          userId: id,
          division: data.division,
          specialization: data.expertise,
          roleTitle: 'Trainer / Specialist',
        },
        update: {
          ...(data.division !== undefined ? { division: data.division } : {}),
          ...(data.expertise !== undefined ? { specialization: data.expertise } : {}),
        },
      });
    }

    return { success: true };
  }

  async getTraineesPaginated(query: any) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 20);

    const where: any = {
      role: Role.TRAINEE,
      accountStatus: { in: [AccountStatus.ACTIVE, AccountStatus.SUSPENDED] },
    };

    if (query.status === 'Active') {
      where.accountStatus = AccountStatus.ACTIVE;
    } else if (query.status === 'Inactive') {
      where.accountStatus = AccountStatus.SUSPENDED;
    }

    if (query.division && query.division !== 'All') {
      where.traineeProfile = { stationOffice: query.division };
    }

    if (query.courseId && query.courseId !== 'All') {
      where.enrollments = {
        some: {
          courseId: query.courseId,
          ...(query.enrollmentStatus && query.enrollmentStatus !== 'All'
            ? { status: query.enrollmentStatus }
            : {}),
        },
      };
    } else if (query.enrollmentStatus && query.enrollmentStatus !== 'All') {
      where.enrollments = {
        some: { status: query.enrollmentStatus },
      };
    }

    if (query.search && String(query.search).trim()) {
      const q = String(query.search).trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { traineeProfile: { stationOffice: { contains: q, mode: 'insensitive' } } },
        { traineeProfile: { designation: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
    let orderBy: any[] = [{ createdAt: 'desc' }, { id: 'asc' }];
    if (query.sortBy === 'name') {
      orderBy = [{ fullName: sortOrder }, { id: 'asc' }];
    } else if (query.sortBy === 'createdAt') {
      orderBy = [{ createdAt: sortOrder }, { id: 'asc' }];
    } else if (query.sortBy === 'lastLoginAt') {
      orderBy = [{ lastLoginAt: sortOrder }, { id: 'asc' }];
    }

    const [totalRecords, activeCount, inactiveCount, trainees] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.count({
        where: { role: Role.TRAINEE, accountStatus: AccountStatus.ACTIVE },
      }),
      this.prisma.user.count({
        where: { role: Role.TRAINEE, accountStatus: AccountStatus.SUSPENDED },
      }),
      this.prisma.user.findMany({
        where,
        include: {
          traineeProfile: true,
          enrollments: true,
        },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const colors = [
      'bg-blue-100 text-blue-800',
      'bg-emerald-100 text-emerald-800',
      'bg-amber-100 text-amber-800',
      'bg-purple-100 text-purple-800',
      'bg-rose-100 text-rose-800',
    ];

    const data = trainees.map((tr, idx) => {
      const parts = tr.fullName.split(' ');
      const initials = (parts[0]?.[0] || 'T') + (parts[1]?.[0] || 'N');
      const activeEnrollments = tr.enrollments.filter((e) => e.status !== 'DROPPED');
      const enrolledCoursesCount = activeEnrollments.length;
      const completedCount = activeEnrollments.filter((e) => e.status === 'COMPLETED').length;
      const avgProgress =
        activeEnrollments.length > 0
          ? Math.round(
              activeEnrollments.reduce((sum, e) => sum + e.completionPercentage, 0) /
                activeEnrollments.length
            )
          : 0;

      return {
        id: tr.id,
        name: tr.fullName,
        email: tr.email,
        initials: initials.toUpperCase(),
        avatarBg: colors[idx % colors.length],
        division: tr.traineeProfile?.stationOffice || 'General',
        designation: tr.traineeProfile?.designation || null,
        organization: null,
        enrolledCourses: enrolledCoursesCount,
        completedCourses: completedCount,
        progress: avgProgress,
        joinedAt: tr.createdAt.toISOString(),
        lastLoginAt: tr.lastLoginAt ? tr.lastLoginAt.toISOString() : null,
        lastActive: tr.lastLoginAt
          ? new Date(tr.lastLoginAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
            })
          : 'Never',
        status: tr.accountStatus === AccountStatus.ACTIVE ? 'Active' : 'Inactive',
      };
    });

    const totalPages = Math.max(Math.ceil(totalRecords / limit), 1);
    return {
      data,
      counts: {
        all: activeCount + inactiveCount,
        active: activeCount,
        inactive: inactiveCount,
      },
      pagination: {
        page,
        limit,
        totalRecords,
        totalPages,
      },
    };
  }

  async getTraineeDetails(id: string) {
    const tr = await this.prisma.user.findUnique({
      where: { id },
      include: {
        traineeProfile: true,
        enrollments: {
          include: {
            course: {
              include: {
                author: { select: { fullName: true } },
                trainers: { include: { user: { select: { fullName: true } } } },
              },
            },
          },
          orderBy: { enrolledAt: 'desc' },
        },
      },
    });
    if (!tr || tr.role !== Role.TRAINEE) {
      throw new NotFoundException('Trainee not found');
    }

    const activeEnrollments = tr.enrollments.filter((e) => e.status !== 'DROPPED');
    const completedCourses = activeEnrollments.filter((e) => e.status === 'COMPLETED').length;
    const inProgressCourses = activeEnrollments.filter(
      (e) => e.status === 'ENROLLED' || e.status === 'IN_PROGRESS'
    ).length;
    const droppedCourses = tr.enrollments.filter((e) => e.status === 'DROPPED').length;
    const avgProgress =
      activeEnrollments.length > 0
        ? Math.round(
            activeEnrollments.reduce((sum, e) => sum + e.completionPercentage, 0) /
              activeEnrollments.length
          )
        : 0;

    return {
      id: tr.id,
      name: tr.fullName,
      email: tr.email,
      division: tr.traineeProfile?.stationOffice || 'General',
      designation: tr.traineeProfile?.designation || null,
      organization: null,
      status: tr.accountStatus === AccountStatus.ACTIVE ? 'Active' : 'Inactive',
      joinedAt: tr.createdAt.toISOString(),
      lastLoginAt: tr.lastLoginAt ? tr.lastLoginAt.toISOString() : null,
      summary: {
        totalEnrolled: activeEnrollments.length,
        completedCourses,
        inProgressCourses,
        droppedCourses,
        averageProgress: avgProgress,
      },
      enrollments: tr.enrollments.map((e) => ({
        id: e.id,
        courseId: e.courseId,
        courseTitle: e.course?.title || 'Untitled Course',
        trainerName:
          e.course?.trainers?.[0]?.user?.fullName ||
          e.course?.author?.fullName ||
          'Senior Instructor',
        enrolledAt: e.enrolledAt.toISOString(),
        status: e.status,
        completionPercentage: e.completionPercentage,
        completedAt: e.completedAt ? e.completedAt.toISOString() : null,
      })),
    };
  }

  async getTrainees() {
    const trainees = await this.prisma.user.findMany({
      where: {
        role: Role.TRAINEE,
        accountStatus: { in: [AccountStatus.ACTIVE, AccountStatus.SUSPENDED] },
      },
      include: {
        traineeProfile: true,
        enrollments: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return trainees.map((tr) => {
      const parts = tr.fullName.split(' ');
      const initials = (parts[0]?.[0] || 'T') + (parts[1]?.[0] || 'N');
      const enrolledCoursesCount = tr.enrollments.length;
      const avgProgress =
        tr.enrollments.length > 0
          ? Math.round(tr.enrollments.reduce((sum, e) => sum + e.completionPercentage, 0) / tr.enrollments.length)
          : 0;

      const lastActiveDate = tr.lastLoginAt || tr.updatedAt;
      const lastActiveStr = lastActiveDate
        ? new Date(lastActiveDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
        : 'Active';

      const colors = [
        'bg-blue-100 text-blue-800',
        'bg-emerald-100 text-emerald-800',
        'bg-indigo-100 text-indigo-800',
        'bg-violet-100 text-violet-800',
        'bg-amber-100 text-amber-800',
      ];
      const avatarBg = colors[Math.abs(tr.id.charCodeAt(0)) % colors.length];

      return {
        id: tr.id,
        name: tr.fullName,
        email: tr.email,
        division: tr.traineeProfile?.stationOffice || tr.organization || 'Regional Met Centre',
        enrolledCount: enrolledCoursesCount,
        avgProgress,
        lastActive: lastActiveStr,
        status: tr.accountStatus === AccountStatus.ACTIVE ? 'Active' : 'Inactive',
        initials,
        avatarBg,
      };
    });
  }

  async deleteTrainer(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Trainer not found');
    if (!user.email) {
      throw new BadRequestException('Trainer does not have a registered email address.');
    }

    await this.emailService.sendTrainerDeletedEmail(user.email, user.fullName);

    await this.prisma.user.update({
      where: { id },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });

    return {
      success: true,
      emailSent: true,
      message: 'Trainer deletion completed successfully. Deletion email accepted by the SMTP server.',
    };
  }

  async updateTrainee(id: string, data: any) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Trainee not found');
    if (user.role !== Role.TRAINEE) {
      throw new BadRequestException('Selected user is not a trainee.');
    }

    let emailSent = false;
    let statusMessage = 'Trainee updated successfully.';

    if (data.status !== undefined) {
      const isActivating = data.status === 'Active';
      const targetStatus = isActivating ? AccountStatus.ACTIVE : AccountStatus.SUSPENDED;
      const statusChanged = user.accountStatus !== targetStatus;

      if (statusChanged) {
        await this.prisma.user.update({
          where: { id },
          data: { accountStatus: targetStatus },
        });

        if (user.email) {
          try {
            emailSent = isActivating
              ? await this.emailService.sendTraineeActivatedEmail(user.email, user.fullName)
              : await this.emailService.sendTraineeDeactivatedEmail(user.email, user.fullName);
            statusMessage = isActivating
              ? 'Trainee activated and email accepted by SMTP.'
              : 'Trainee deactivated and email accepted by SMTP.';
          } catch {
            emailSent = false;
            statusMessage =
              'Trainee status updated, but the email notification could not be sent.';
          }
        }
      }
    }

    if (data.division !== undefined) {
      await this.prisma.traineeProfile.upsert({
        where: { userId: id },
        create: {
          userId: id,
          stationOffice: data.division,
          designation: 'Meteorological Staff',
        },
        update: {
          stationOffice: data.division,
        },
      });
    }

    return { success: true };
  }

  // ---------------------------------------------------------------------------
  // 5. COMPETENCIES MATRIX
  // ---------------------------------------------------------------------------
  async getCompetencies() {
    const comps = await this.prisma.competency.findMany({
      include: {
        scores: true,
      },
    });

    return comps.map((c, idx) => {
      const avgScore = c.scores.length > 0
        ? Math.round(c.scores.reduce((sum, s) => sum + s.score, 0) / c.scores.length)
        : null;

      const targetScore = c.scores.length > 0 && c.scores[0].targetScore
        ? Math.round(c.scores[0].targetScore)
        : 80;

      const diff = avgScore !== null ? avgScore - targetScore : null;
      const changeStr = diff !== null ? (diff >= 0 ? `+${diff}%` : `${diff}%`) : 'N/A';

      return {
        id: c.id,
        subject: c.name,
        score: avgScore !== null ? avgScore : 0,
        unmeasured: avgScore === null,
        change: changeStr,
        isPositive: diff !== null ? diff >= 0 : false,
        level: avgScore !== null ? avgScore : 0,
        targetScore,
        category: c.category,
        ring: {
          r: 28 + idx * 8,
          val: avgScore !== null ? avgScore : 0,
          color: c.color || '#1f5eff',
        },
      };
    });
  }

  async createCompetency(data: any) {
    const created = await this.prisma.competency.create({
      data: {
        name: data.name || data.subject,
        category: data.category || 'General',
        color: data.color || '#1f5eff',
        description: data.description || null,
      },
    });

    if (data.targetScore || data.score) {
      const trainees = await this.prisma.user.findMany({ where: { role: Role.TRAINEE } });
      if (trainees.length > 0) {
        await this.prisma.userCompetencyScore.createMany({
          data: trainees.map((tr) => ({
            userId: tr.id,
            competencyId: created.id,
            score: Number(data.score) || 75,
            targetScore: Number(data.targetScore) || 85,
          })),
        });
      }
    }

    return { success: true, competency: created };
  }

  async updateCompetency(id: string, data: any) {
    const comp = await this.prisma.competency.findUnique({ where: { id } });
    if (!comp) throw new NotFoundException('Competency not found');

    const updated = await this.prisma.competency.update({
      where: { id },
      data: {
        ...(data.subject !== undefined || data.name !== undefined ? { name: data.subject || data.name } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.color !== undefined ? { color: data.color } : {}),
      },
    });

    if (data.score !== undefined || data.targetScore !== undefined) {
      await this.prisma.userCompetencyScore.updateMany({
        where: { competencyId: id },
        data: {
          ...(data.score !== undefined ? { score: Number(data.score) } : {}),
          ...(data.targetScore !== undefined ? { targetScore: Number(data.targetScore) } : {}),
        },
      });
    }

    return { success: true, competency: updated };
  }

  async deleteCompetency(id: string) {
    const comp = await this.prisma.competency.findUnique({ where: { id } });
    if (!comp) throw new NotFoundException('Competency not found');

    await this.prisma.userCompetencyScore.deleteMany({ where: { competencyId: id } });
    await this.prisma.competency.delete({ where: { id } });

    return { success: true, id };
  }

  // ---------------------------------------------------------------------------
  // 5b. DIVISIONS CRUD
  // ---------------------------------------------------------------------------
  async createDivision(data: any) {
    let org = await this.prisma.organization.findFirst();
    if (!org) {
      org = await this.prisma.organization.create({
        data: {
          name: 'India Meteorological Department (MoES)',
          code: 'IMD',
        },
      });
    }

    const created = await this.prisma.division.create({
      data: {
        organizationId: org.id,
        name: data.name,
        zone: data.zone || 'National',
        color: data.color || '#1f5eff',
      },
    });

    return { success: true, division: created };
  }

  // ---------------------------------------------------------------------------
  // 6. PORTAL SETTINGS
  // ---------------------------------------------------------------------------
  async getSettings() {
    let settings = await this.prisma.portalSettings.findFirst();
    if (!settings) {
      settings = await this.prisma.portalSettings.create({
        data: {
          portalName: 'Capacity Connect - India Meteorological Department',
          defaultLanguage: 'English',
          timeZone: 'Asia/Kolkata',
          supportEmail: 'support.capacity@imd.gov.in',
          requireAdminApproval: true,
          restrictOrgEmails: true,
          detectTabSwitching: true,
          allowRetakes: true,
          sendDeadlineReminders: true,
        },
      });
    }

    return {
      portalName: settings.portalName,
      defaultLanguage: settings.defaultLanguage,
      timeZone: settings.timeZone,
      supportEmail: settings.supportEmail,
      requireAdminApproval: settings.requireAdminApproval,
      restrictOrgEmails: settings.restrictOrgEmails,
      detectTabSwitching: settings.detectTabSwitching,
      allowRetakes: settings.allowRetakes,
      sendDeadlineReminders: settings.sendDeadlineReminders,
    };
  }

  async updateSettings(data: any) {
    let settings = await this.prisma.portalSettings.findFirst();
    if (!settings) {
      settings = await this.prisma.portalSettings.create({ data });
    } else {
      settings = await this.prisma.portalSettings.update({
        where: { id: settings.id },
        data: {
          ...(data.portalName !== undefined ? { portalName: data.portalName } : {}),
          ...(data.defaultLanguage !== undefined ? { defaultLanguage: data.defaultLanguage } : {}),
          ...(data.timeZone !== undefined ? { timeZone: data.timeZone } : {}),
          ...(data.supportEmail !== undefined ? { supportEmail: data.supportEmail } : {}),
          ...(data.requireAdminApproval !== undefined ? { requireAdminApproval: Boolean(data.requireAdminApproval) } : {}),
          ...(data.restrictOrgEmails !== undefined ? { restrictOrgEmails: Boolean(data.restrictOrgEmails) } : {}),
          ...(data.detectTabSwitching !== undefined ? { detectTabSwitching: Boolean(data.detectTabSwitching) } : {}),
          ...(data.allowRetakes !== undefined ? { allowRetakes: Boolean(data.allowRetakes) } : {}),
          ...(data.sendDeadlineReminders !== undefined ? { sendDeadlineReminders: Boolean(data.sendDeadlineReminders) } : {}),
        },
      });
    }

    return { success: true, settings };
  }

  // ---------------------------------------------------------------------------
  // 7. DASHBOARD & ANALYTICS DATA
  // ---------------------------------------------------------------------------
  async getDashboardData(filters?: AnalyticsFilterParams) {
    if (this.analyticsEngine) {
      const dashboard = await this.analyticsEngine.getAdminDashboard(filters);
      return {
        totalUsers: dashboard.totals.users,
        totalTrainers: dashboard.totals.trainers,
        totalTrainees: dashboard.totals.trainees,
        pendingCount: dashboard.totals.pendingApprovals,
        activeCoursesCount: dashboard.totals.activeCourses,
        totalCertificates: dashboard.totals.certificatesIssued,
        totalEnrollmentsCount: dashboard.totals.enrollments,
        completedEnrollmentsCount: dashboard.totals.completedEnrollments,
        courseCompletionRate: dashboard.rates.completionRate,
        avgAssessmentScore: dashboard.rates.avgAssessmentScore,
        assessmentPassRate: null,
        avgCompetencyScore: dashboard.rates.avgCompetencyScore,
        verifiedOfficers: dashboard.totals.verifiedOfficers,
        verifiedOfficersRate: dashboard.rates.verifiedOfficersRate,
        activeCoursesRate: dashboard.rates.activeCoursesRate,
        divisionStats: dashboard.divisionStats,
        monthlyEnrollments: dashboard.monthlyEnrollments,
        analytics: dashboard,
      };
    }

    const totalUsers = await this.prisma.user.count();
    const totalTrainers = await this.prisma.user.count({ where: { role: Role.TRAINER } });
    const totalTrainees = await this.prisma.user.count({ where: { role: Role.TRAINEE } });
    const pendingCount = await this.prisma.user.count({ where: { accountStatus: AccountStatus.PENDING_APPROVAL } });
    const activeCoursesCount = await this.prisma.course.count({ where: { status: CourseStatus.ACTIVE } });
    const divisions = await this.prisma.division.findMany({ include: { userProfiles: true } });

    const divisionStats = divisions.map((d) => {
      const userCount = d.userProfiles.length;
      return {
        id: d.id,
        name: d.name,
        count: userCount,
        change: userCount > 0 ? `+${userCount}` : '0',
        isPositive: userCount > 0,
        color: d.color || '#1f5eff',
      };
    });

    // Derive monthly enrollments dynamically from database course enrollments
    const enrollments = await this.prisma.courseEnrollment.findMany({
      select: {
        enrolledAt: true,
        completionPercentage: true,
      },
    });

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    // Build exact last 6 calendar months with year and month matching
    const last6Months: { year: number; month: number; label: string }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      last6Months.push({
        year: d.getFullYear(),
        month: d.getMonth(),
        label: monthNames[d.getMonth()],
      });
    }

    const monthlyEnrollments = last6Months.map(({ year, month, label }) => {
      const monthEnrollments = enrollments.filter((e) => {
        const enrolledDate = new Date(e.enrolledAt);
        return enrolledDate.getFullYear() === year && enrolledDate.getMonth() === month;
      });
      const enrolled = monthEnrollments.length;
      const completed = monthEnrollments.filter((e) => e.completionPercentage >= 100).length;
      return {
        month: label,
        enrolled,
        completed,
      };
    });

    // Total certificates issued
    const totalCertificates = await this.prisma.certificate.count();

    // Average assessment score across all attempts
    const attempts = await this.prisma.assessmentAttempt.findMany({ select: { score: true, passed: true } });
    const avgAssessmentScore = attempts.length > 0
      ? Math.round(attempts.reduce((acc, a) => acc + (a.score || 0), 0) / attempts.length)
      : 0;

    // Assessment pass rate
    const passedAttemptsCount = attempts.filter((a) => a.passed).length;
    const assessmentPassRate = attempts.length > 0
      ? Math.round((passedAttemptsCount / attempts.length) * 100)
      : 0;

    // Course completion rate
    const totalEnrollmentsCount = enrollments.length;
    const completedEnrollmentsCount = enrollments.filter((e) => e.completionPercentage >= 100).length;
    const courseCompletionRate = totalEnrollmentsCount > 0
      ? Math.round((completedEnrollmentsCount / totalEnrollmentsCount) * 100)
      : 0;

    return {
      totalUsers,
      totalTrainers,
      totalTrainees,
      pendingCount,
      activeCoursesCount,
      totalCertificates,
      totalEnrollmentsCount,
      completedEnrollmentsCount,
      courseCompletionRate,
      avgAssessmentScore,
      assessmentPassRate,
      divisionStats,
      monthlyEnrollments,
    };
  }

  // ---------------------------------------------------------------------------
  // 8. DEDICATED ANALYTICS ENDPOINTS
  // ---------------------------------------------------------------------------
  async getAnalyticsOverview(filters?: AnalyticsFilterParams) {
    if (this.analyticsEngine) {
      const analysis = await this.analyticsEngine.getAdminAnalysis(filters);
      return {
        totalUsers:
          analysis.kpis.activeLearners + analysis.kpis.activeTrainers,
        totalTrainers: analysis.kpis.activeTrainers,
        totalTrainees: analysis.kpis.activeLearners,
        totalCourses: analysis.coursePerformance.length,
        totalEnrollments: analysis.kpis.totalEnrollments,
        completedEnrollments: analysis.kpis.completedEnrollments,
        completionRate: analysis.kpis.completionRate,
        avgAssessmentScore: analysis.kpis.avgAssessmentScore,
        assessmentPassRate: analysis.kpis.assessmentPassRate,
        totalCertificates: analysis.kpis.certificatesIssued,
        avgCompetencyScore: null,
        analysis,
      };
    }

    const totalUsers = await this.prisma.user.count();
    const totalTrainers = await this.prisma.user.count({ where: { role: Role.TRAINER } });
    const totalTrainees = await this.prisma.user.count({ where: { role: Role.TRAINEE } });
    const totalCourses = await this.prisma.course.count({ where: { status: CourseStatus.ACTIVE } });
    const totalCertificates = await this.prisma.certificate.count();

    const enrollmentWhere: any = {};
    if (filters?.courseId) {
      enrollmentWhere.courseId = filters.courseId;
    }

    const enrollments = await this.prisma.courseEnrollment.findMany({
      where: enrollmentWhere,
      select: {
        id: true,
        completionPercentage: true,
        enrolledAt: true,
        completedAt: true,
      },
    });

    const totalEnrollments = enrollments.length;
    const completedEnrollments = enrollments.filter((e) => e.completionPercentage >= 100).length;
    const completionRate = totalEnrollments > 0 ? Math.round((completedEnrollments / totalEnrollments) * 100) : 0;

    const attempts = await this.prisma.assessmentAttempt.findMany({
      select: { score: true, passed: true, submittedAt: true },
    });
    const avgAssessmentScore = attempts.length > 0
      ? Math.round(attempts.reduce((sum, a) => sum + (a.score || 0), 0) / attempts.length)
      : 0;
    const passRate = attempts.length > 0
      ? Math.round((attempts.filter((a) => a.passed).length / attempts.length) * 100)
      : 0;

    const compScores = await this.prisma.userCompetencyScore.findMany({ select: { score: true } });
    const avgCompetencyScore = compScores.length > 0
      ? Math.round(compScores.reduce((sum, c) => sum + (c.score || 0), 0) / compScores.length)
      : 0;

    return {
      totalUsers,
      totalTrainers,
      totalTrainees,
      totalCourses,
      totalEnrollments,
      completedEnrollments,
      completionRate,
      avgAssessmentScore,
      assessmentPassRate: passRate,
      totalCertificates,
      avgCompetencyScore,
    };
  }

  async getAnalyticsEnrollments(filters?: AnalyticsFilterParams) {
    if (this.analyticsEngine) {
      const analysis = await this.analyticsEngine.getAdminAnalysis(filters);
      return analysis.monthlyEnrollments.map((m) => ({
        month: m.month,
        enrolled: m.enrollments,
        completed: m.completions,
      }));
    }

    const enrollments = await this.prisma.courseEnrollment.findMany({
      select: { enrolledAt: true, completionPercentage: true },
    });

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const result = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const monthItems = enrollments.filter((e) => {
        const itemDate = new Date(e.enrolledAt);
        return itemDate.getFullYear() === y && itemDate.getMonth() === m;
      });
      result.push({
        month: monthNames[m],
        enrolled: monthItems.length,
        completed: monthItems.filter((e) => e.completionPercentage >= 100).length,
      });
    }
    return result;
  }

  async getAnalyticsAssessments(filters?: AnalyticsFilterParams) {
    if (this.analyticsEngine) {
      const analysis = await this.analyticsEngine.getAdminAnalysis(filters);
      return {
        totalAttempts: analysis.assessmentOutcomes.totalAttempts,
        passed: analysis.assessmentOutcomes.passedCount,
        failed: analysis.assessmentOutcomes.retakeNeededCount,
        notAttempted: analysis.assessmentOutcomes.notAttemptedCount,
        passRate: analysis.assessmentOutcomes.passRate,
        avgScore: analysis.assessmentOutcomes.avgScore,
        breakdown: analysis.assessmentOutcomes,
      };
    }

    const attempts = await this.prisma.assessmentAttempt.findMany({
      include: {
        assessment: { select: { title: true } },
      },
    });

    const totalAttempts = attempts.length;
    const passed = attempts.filter((a) => a.passed).length;
    const failed = totalAttempts - passed;
    const avgScore = totalAttempts > 0
      ? Math.round(attempts.reduce((sum, a) => sum + (a.score || 0), 0) / totalAttempts)
      : 0;

    return {
      totalAttempts,
      passed,
      failed,
      passRate: totalAttempts > 0 ? Math.round((passed / totalAttempts) * 100) : 0,
      avgScore,
    };
  }

  async getAnalyticsParticipation(filters?: AnalyticsFilterParams) {
    if (this.analyticsEngine) {
      const analysis = await this.analyticsEngine.getAdminAnalysis(filters);
      return analysis.divisionAnalysis.map((d) => ({
        id: d.id,
        name: d.name,
        zone: d.zone,
        count: d.count,
        traineesCount: d.count,
        color: d.color,
        completionRate: d.completionRate,
        certifiedCount: d.completions,
        status:
          d.completionRate === null
            ? 'No Data'
            : d.completionRate >= 70
              ? 'On Track'
              : 'Attention',
      }));
    }

    const divisions = await this.prisma.division.findMany({
      include: {
        userProfiles: {
          include: {
            user: {
              include: {
                enrollments: true,
                issuedCertificates: true,
              },
            },
          },
        },
      },
    });

    return divisions.map((d) => {
      const traineesCount = d.userProfiles.length;
      let totalEnrolled = 0;
      let totalCompleted = 0;
      let certCount = 0;

      d.userProfiles.forEach((p) => {
        if (p.user) {
          totalEnrolled += p.user.enrollments.length;
          totalCompleted += p.user.enrollments.filter((e) => e.completionPercentage >= 100).length;
          certCount += p.user.issuedCertificates.length;
        }
      });

      const completionRate = totalEnrolled > 0 ? Math.round((totalCompleted / totalEnrolled) * 100) : 0;

      return {
        id: d.id,
        name: d.name,
        zone: d.zone || 'Central',
        count: traineesCount,
        traineesCount,
        color: d.color || '#1f5eff',
        completionRate,
        certifiedCount: certCount,
        status: completionRate >= 70 ? 'On Track' : 'Attention',
      };
    });
  }
}
