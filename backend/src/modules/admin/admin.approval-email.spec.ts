import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccountStatus, EmailDeliveryStatus, Role } from '@prisma/client';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { EmailService } from '../email/email.service';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';

describe('Admin Approval Email Workflow', () => {
  describe('EmailService approval emails', () => {
    const createConfigService = (overrides: Record<string, any> = {}) =>
      ({
        get: jest.fn((key: string, defaultValue?: any) => {
          const map: Record<string, any> = {
            'smtp.host': 'smtp.example.com',
            'smtp.port': 587,
            'smtp.user': 'smtp-user',
            'smtp.password': 'smtp-pass',
            'smtp.from': 'Capacity Connect <noreply@imd.gov.in>',
            FRONTEND_URL: 'https://portal.imd.gov.in',
            ...overrides,
          };
          return key in map ? map[key] : defaultValue;
        }),
      }) as unknown as ConfigService;

    it('sends Trainer approval email with escaped HTML and login link', async () => {
      const emailService = new EmailService(createConfigService());
      const sendMailMock = jest.fn().mockResolvedValue({ messageId: 'msg-1' });
      (emailService as any).transporter = { sendMail: sendMailMock };

      const result = await emailService.sendTrainerApprovalEmail(
        'trainer@imd.gov.in',
        'Dr. <Jane> & "Doe"',
      );

      expect(result).toEqual({ sent: true, providerConfigured: true });
      expect(sendMailMock).toHaveBeenCalledTimes(1);
      const mailArg = sendMailMock.mock.calls[0][0];
      expect(mailArg.to).toBe('trainer@imd.gov.in');
      expect(mailArg.subject).toContain('Trainer Account Has Been Approved');
      expect(mailArg.html).toContain('Dr. &lt;Jane&gt; &amp; &quot;Doe&quot;');
      expect(mailArg.html).toContain('https://portal.imd.gov.in/signin');
      expect(mailArg.text).toContain('Approved Role: Trainer');
    });

    it('sends Trainee approval email with login link and instructions', async () => {
      const emailService = new EmailService(createConfigService());
      const sendMailMock = jest.fn().mockResolvedValue({ messageId: 'msg-2' });
      (emailService as any).transporter = { sendMail: sendMailMock };

      const result = await emailService.sendTraineeApprovalEmail(
        'trainee@imd.gov.in',
        'Aarav Sharma',
      );

      expect(result).toEqual({ sent: true, providerConfigured: true });
      const mailArg = sendMailMock.mock.calls[0][0];
      expect(mailArg.subject).toContain('Trainee Account Has Been Approved');
      expect(mailArg.html).toContain('Aarav Sharma');
      expect(mailArg.html).toContain('https://portal.imd.gov.in/signin');
      expect(mailArg.text).toContain('Approved Role: Trainee');
    });

    it('never reports unconfigured SMTP as delivered', async () => {
      const emailService = new EmailService(
        createConfigService({ 'smtp.user': '', 'smtp.password': '' }),
      );
      const result = await emailService.sendTraineeApprovalEmail(
        'trainee@imd.gov.in',
        'Aarav Sharma',
      );
      expect(result.sent).toBe(false);
      expect(result.providerConfigured).toBe(false);
    });
  });

  describe('AdminService.approveUser and retryApprovalEmail', () => {
    const makeMocks = () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn(),
          findUniqueOrThrow: jest.fn(),
          updateMany: jest.fn(),
        },
        emailDelivery: {
          upsert: jest.fn(),
          update: jest.fn(),
          updateMany: jest.fn(),
          findUnique: jest.fn(),
          create: jest.fn(),
        },
        $transaction: jest.fn(async (cb: any) => cb(prisma)),
      };
      const auditService: any = { logEvent: jest.fn().mockResolvedValue(undefined) };
      const emailService: any = {
        sendTrainerApprovalEmail: jest.fn(),
        sendTraineeApprovalEmail: jest.fn(),
      };
      const service = new AdminService(prisma, auditService, emailService);
      return { service, prisma, auditService, emailService };
    };

    const baseUser = {
      id: 'user-1',
      email: 'trainee@imd.gov.in',
      fullName: 'Aarav Sharma',
      role: Role.TRAINEE,
      accountStatus: AccountStatus.PENDING_APPROVAL,
      emailVerifiedAt: new Date('2026-01-01T00:00:00Z'),
    };

    it('approves user and sends email after transaction commits', async () => {
      const { service, prisma, emailService } = makeMocks();
      prisma.user.findUnique.mockResolvedValue(baseUser);
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...baseUser,
        accountStatus: AccountStatus.ACTIVE,
      });
      emailService.sendTraineeApprovalEmail.mockResolvedValue({
        sent: true,
        providerConfigured: true,
      });

      const res = await service.approveUser('admin-1', 'user-1');

      expect(res.success).toBe(true);
      expect(res.emailSent).toBe(true);
      expect(res.emailDeliveryStatus).toBe(EmailDeliveryStatus.SENT);
      expect(prisma.emailDelivery.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: EmailDeliveryStatus.SENT }),
        }),
      );
    });

    it('does not roll back approval when SMTP fails', async () => {
      const { service, prisma, emailService } = makeMocks();
      prisma.user.findUnique.mockResolvedValue(baseUser);
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...baseUser,
        accountStatus: AccountStatus.ACTIVE,
      });
      emailService.sendTraineeApprovalEmail.mockResolvedValue({
        sent: false,
        providerConfigured: true,
        error: 'SMTP timeout',
      });

      const res = await service.approveUser('admin-1', 'user-1');

      expect(res.success).toBe(true);
      expect(res.user.accountStatus).toBe(AccountStatus.ACTIVE);
      expect(res.emailSent).toBe(false);
      expect(res.emailDeliveryStatus).toBe(EmailDeliveryStatus.FAILED);
      expect(res.message).toContain('SMTP timeout');
    });

    it('rejects unverified email approval', async () => {
      const { service, prisma } = makeMocks();
      prisma.user.findUnique.mockResolvedValue({ ...baseUser, emailVerifiedAt: null });

      await expect(service.approveUser('admin-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects unsupported role approval', async () => {
      const { service, prisma } = makeMocks();
      prisma.user.findUnique.mockResolvedValue({ ...baseUser, role: Role.ADMIN });

      await expect(service.approveUser('admin-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('prevents duplicate approval for already-active user', async () => {
      const { service, prisma } = makeMocks();
      prisma.user.findUnique.mockResolvedValue({
        ...baseUser,
        accountStatus: AccountStatus.ACTIVE,
      });

      await expect(service.approveUser('admin-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('retries failed approval email without changing account status', async () => {
      const { service, prisma, emailService } = makeMocks();
      prisma.user.findUnique.mockResolvedValue({
        ...baseUser,
        accountStatus: AccountStatus.ACTIVE,
      });
      prisma.emailDelivery.findUnique.mockResolvedValue({
        status: EmailDeliveryStatus.FAILED,
      });
      prisma.emailDelivery.updateMany.mockResolvedValue({ count: 1 });
      emailService.sendTraineeApprovalEmail.mockResolvedValue({
        sent: true,
        providerConfigured: true,
      });

      const res = await service.retryApprovalEmail('admin-1', 'user-1');

      expect(res.success).toBe(true);
      expect(res.emailSent).toBe(true);
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('protects against concurrent retry sends', async () => {
      const { service, prisma } = makeMocks();
      prisma.user.findUnique.mockResolvedValue({
        ...baseUser,
        accountStatus: AccountStatus.ACTIVE,
      });
      prisma.emailDelivery.findUnique.mockResolvedValue({
        status: EmailDeliveryStatus.PROCESSING,
      });
      prisma.emailDelivery.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.retryApprovalEmail('admin-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('recovers stale PROCESSING status on retry', async () => {
      const { service, prisma, emailService } = makeMocks();
      prisma.user.findUnique.mockResolvedValue({
        ...baseUser,
        accountStatus: AccountStatus.ACTIVE,
      });
      prisma.emailDelivery.findUnique.mockResolvedValue({
        status: EmailDeliveryStatus.PROCESSING,
        updatedAt: new Date(Date.now() - 10 * 60 * 1000),
      });
      prisma.emailDelivery.updateMany.mockResolvedValue({ count: 1 });
      emailService.sendTraineeApprovalEmail.mockResolvedValue({
        sent: true,
        providerConfigured: true,
      });

      const res = await service.retryApprovalEmail('admin-1', 'user-1');
      expect(res.emailSent).toBe(true);
    });

    it('requires ADMIN role on AdminController', () => {
      const roles = Reflect.getMetadata(ROLES_KEY, AdminController);
      expect(roles).toContain(Role.ADMIN);
    });
  });
});
