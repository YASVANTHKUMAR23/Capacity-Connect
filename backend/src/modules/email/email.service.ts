import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('smtp.host');
    const port = this.configService.get<number>('smtp.port');
    const user = this.configService.get<string>('smtp.user');
    const pass = this.configService.get<string>('smtp.password');

    if (user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
    } else {
      this.logger.warn('SMTP credentials not configured. Emails will be logged to console in dev mode.');
    }
  }

  async sendVerificationOtp(email: string, otp: string): Promise<void> {
    const from = this.configService.get<string>('smtp.from');

    if (this.transporter) {
      try {
        await this.transporter.sendMail({
          from,
          to: email,
          subject: `${otp} is your Capacity Connect Verification Code (IMD)`,
          html: `
            <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; rounded: 12px; background-color: #ffffff;">
              <h2 style="color: #0f172a; margin-bottom: 8px;">Capacity Connect</h2>
              <p style="color: #64748b; font-size: 14px; margin-top: 0;">India Meteorological Department (IMD) | Ministry of Earth Sciences</p>
              <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
              <p style="color: #334155; font-size: 15px;">Welcome to Capacity Connect. Please use the following 6-digit One-Time Password (OTP) to verify your official email address:</p>
              <div style="background-color: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 20px; text-align: center; margin: 24px 0;">
                <span style="font-size: 36px; font-weight: 700; letter-spacing: 8px; color: #1e40af;">${otp}</span>
              </div>
              <p style="color: #475569; font-size: 14px;"><strong>Note:</strong> This verification code is valid for <strong>10 minutes</strong> and can only be used once.</p>
              <p style="color: #64748b; font-size: 13px;">After email verification, your account will undergo review and approval by an authorized administrator before you can sign in.</p>
              <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
              <p style="color: #94a3b8; font-size: 12px; margin: 0;">If you did not request this verification code, please ignore this email or contact portal administration.</p>
            </div>
          `,
        });
      } catch (err) {
        this.logger.error('Failed to send verification OTP via SMTP:', err);
      }
    } else {
      this.logger.log(`[DEV EMAIL] Verification OTP for ${email}: ${otp} (valid for 10 minutes)`);
    }
  }

  async sendVerificationEmail(email: string, otp: string): Promise<void> {
    return this.sendVerificationOtp(email, otp);
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const frontendUrl = this.configService.get<string>('FRONTEND_URL', 'http://localhost:5173');
    const resetUrl = `${frontendUrl}/reset-password?token=${token}`;
    const from = this.configService.get<string>('smtp.from');

    if (this.transporter) {
      try {
        await this.transporter.sendMail({
          from,
          to: email,
          subject: 'Reset your Capacity Connect Password (IMD)',
          html: `
            <h2>Capacity Connect — Ministry of Earth Sciences (IMD)</h2>
            <p>A password reset request was received for your account.</p>
            <p><a href="${resetUrl}">Click here to reset your password</a></p>
            <p>This reset link expires in 15 minutes. If you did not request this, please disregard this email.</p>
          `,
        });
      } catch (err) {
        this.logger.error('Failed to send password reset email via SMTP:', err);
      }
    } else {
      this.logger.log(`[DEV EMAIL] Password reset email to ${email}. Token: ${token} | URL: ${resetUrl}`);
    }
  }

  private async sendTrainerLifecycleEmail(
    email: string,
    subject: string,
    text: string,
  ): Promise<boolean> {
    const from = this.configService.get<string>('smtp.from');
    if (this.transporter) {
      await this.transporter.sendMail({
        from,
        to: email,
        subject,
        text,
      });
      return true;
    }
    this.logger.log(`[DEV EMAIL] Trainer lifecycle email to ${email} | Subject: ${subject}`);
    return true;
  }

  async sendTrainerActivatedEmail(email: string, trainerName: string): Promise<boolean> {
    const subject = 'Your Capacity Connect Trainer Account Has Been Activated';
    const text = `Dear ${trainerName},\n\nWe are pleased to inform you that your trainer account on the Capacity Connect – IMD Training Portal has been successfully activated by the Administrator.\n\nYou can now access the Trainer Portal using your registered credentials.\n\nYou can log in and continue your trainer activities.\n\nRegards,\n\nCapacity Connect Administration Team\nIndia Meteorological Department`;
    return this.sendTrainerLifecycleEmail(email, subject, text);
  }

  async sendTrainerDeactivatedEmail(email: string, trainerName: string): Promise<boolean> {
    const subject = 'Important: Your Capacity Connect Trainer Account Has Been Deactivated';
    const text = `Dear ${trainerName},\n\nThis is to inform you that your trainer account on the Capacity Connect – IMD Training Portal has been deactivated by the Administrator.\n\nAs a result, you will no longer be able to log in to the Trainer Portal.\n\nIf you believe this action was taken in error or require further clarification, please contact the system administrator.\n\nRegards,\n\nCapacity Connect Administration Team\nIndia Meteorological Department`;
    return this.sendTrainerLifecycleEmail(email, subject, text);
  }

  async sendTrainerDeletedEmail(email: string, trainerName: string): Promise<boolean> {
    const subject = 'Important: Your Capacity Connect Trainer Account Has Been Deleted';
    const text = `Dear ${trainerName},\n\nThis is to inform you that your trainer account on the Capacity Connect – IMD Training Portal has been deleted by the Administrator.\n\nYou will no longer have access to the Trainer Portal using this account.\n\nIf you believe this action was taken in error or require further clarification, please contact the system administrator.\n\nRegards,\n\nCapacity Connect Administration Team\nIndia Meteorological Department`;
    return this.sendTrainerLifecycleEmail(email, subject, text);
  }

  async sendTraineeActivatedEmail(email: string, traineeName: string): Promise<boolean> {
    const subject = 'Your Capacity Connect Trainee Account Has Been Activated';
    const text = `Dear ${traineeName},\n\nWe are pleased to inform you that your trainee account on the Capacity Connect – IMD Training Portal has been activated by the Administrator.\n\nYou can now log in using your registered credentials and access learning resources and available courses.\n\nRegards,\n\nCapacity Connect Administration Team\nIndia Meteorological Department`;
    return this.sendTrainerLifecycleEmail(email, subject, text);
  }

  async sendTraineeDeactivatedEmail(email: string, traineeName: string): Promise<boolean> {
    const subject = 'Important: Your Capacity Connect Trainee Account Has Been Deactivated';
    const text = `Dear ${traineeName},\n\nThis is to inform you that your trainee account on the Capacity Connect – IMD Training Portal has been deactivated by the Administrator.\n\nYou will no longer be able to log in while your account remains inactive. Please contact the system administrator for further assistance.\n\nRegards,\n\nCapacity Connect Administration Team\nIndia Meteorological Department`;
    return this.sendTrainerLifecycleEmail(email, subject, text);
  }

  async sendReminderEmail(
    email: string,
    subject: string,
    message: string,
  ): Promise<{ sent: boolean; providerConfigured: boolean }> {
    const from = this.configService.get<string>('smtp.from');
    if (!this.transporter) {
      this.logger.warn(`[DEV EMAIL] SMTP not configured. Reminder email skipped for ${email} | Subject: ${subject}`);
      return { sent: false, providerConfigured: false };
    }
    try {
      await this.transporter.sendMail({
        from,
        to: email,
        subject,
        text: message,
      });
      return { sent: true, providerConfigured: true };
    } catch (err) {
      this.logger.error(`Failed to send reminder email to ${email}:`, err);
      return { sent: false, providerConfigured: true };
    }
  }

  async sendTraineeDeletedEmail(email: string, traineeName: string): Promise<boolean> {
    const subject = 'Important: Your Capacity Connect Trainee Account Has Been Deleted';
    const text = `Dear ${traineeName},\n\nThis is to inform you that your trainee account on the Capacity Connect – IMD Training Portal has been deleted by the Administrator.\n\nYour access to Capacity Connect has been removed. If you believe this deletion was unexpected, please contact the system administrator.\n\nRegards,\n\nCapacity Connect Administration Team\nIndia Meteorological Department`;
    return this.sendTrainerLifecycleEmail(email, subject, text);
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private async sendApprovalEmail(
    email: string,
    name: string,
    roleLabel: 'Trainer' | 'Trainee',
    portalDescription: string,
  ): Promise<{ sent: boolean; providerConfigured: boolean; error?: string }> {
    const from = this.configService.get<string>('smtp.from');
    const frontendUrl = this.configService
      .get<string>('FRONTEND_URL', 'http://localhost:5173')
      .replace(/\/+$/, '');
    const loginUrl = `${frontendUrl}/signin`;

    if (!this.transporter) {
      const error = 'SMTP provider is not configured';
      this.logger.warn(`${error}. Approval email not sent to ${email}.`);
      return { sent: false, providerConfigured: false, error };
    }

    const safeName = this.escapeHtml(name.trim() || roleLabel);
    const safeRole = this.escapeHtml(roleLabel);
    const safeLoginUrl = this.escapeHtml(loginUrl);
    const subject = `Your Capacity Connect ${roleLabel} Account Has Been Approved`;

    const text = [
      `Dear ${name.trim() || roleLabel},`,
      '',
      `Your ${roleLabel} account on the Capacity Connect – IMD Training Portal has been approved and activated by an Administrator.`,
      '',
      `Approved Role: ${roleLabel}`,
      `Account Status: Active`,
      '',
      portalDescription,
      '',
      `To get started, sign in to Capacity Connect using your registered email and password at:`,
      loginUrl,
      '',
      'Regards,',
      'Capacity Connect Administration Team',
      'India Meteorological Department (IMD)',
    ].join('\n');

    const html = `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <h2 style="color: #0f172a; margin-bottom: 4px;">Capacity Connect</h2>
        <p style="color: #64748b; font-size: 13px; margin-top: 0;">India Meteorological Department (IMD) | Ministry of Earth Sciences</p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="color: #1e293b; font-size: 15px;">Dear <strong>${safeName}</strong>,</p>
        <p style="color: #334155; font-size: 15px; line-height: 1.6;">
          Your <strong>${safeRole}</strong> account on the Capacity Connect – IMD Training Portal has been <strong>approved and activated</strong> by an Administrator.
        </p>
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
          <p style="margin: 0 0 6px 0; color: #475569; font-size: 14px;"><strong>Approved Role:</strong> ${safeRole}</p>
          <p style="margin: 0; color: #475569; font-size: 14px;"><strong>Account Status:</strong> Active</p>
        </div>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">${this.escapeHtml(portalDescription)}</p>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
          Sign in to Capacity Connect using your registered email address and password:
        </p>
        <div style="text-align: center; margin: 28px 0;">
          <a href="${safeLoginUrl}" style="display: inline-block; background-color: #1e40af; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 24px; border-radius: 8px;">
            Sign In to Capacity Connect
          </a>
        </div>
        <p style="color: #64748b; font-size: 12px; word-break: break-all;">
          If the button above does not work, copy and paste this link into your browser: <a href="${safeLoginUrl}" style="color: #1e40af;">${safeLoginUrl}</a>
        </p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="color: #94a3b8; font-size: 12px; margin: 0;">
          Capacity Connect Administration Team — India Meteorological Department
        </p>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from,
        to: email,
        subject,
        text,
        html,
      });
      return { sent: true, providerConfigured: true };
    } catch (err: any) {
      const error = err?.message || 'Failed to send approval email via SMTP';
      this.logger.error(`Failed to send ${roleLabel} approval email to ${email}:`, err);
      return { sent: false, providerConfigured: true, error };
    }
  }

  async sendTrainerApprovalEmail(
    email: string,
    trainerName: string,
  ): Promise<{ sent: boolean; providerConfigured: boolean; error?: string }> {
    return this.sendApprovalEmail(
      email,
      trainerName,
      'Trainer',
      'You can now access the Trainer Portal to manage courses, learning materials, assessments, and trainee progress.',
    );
  }

  async sendTraineeApprovalEmail(
    email: string,
    traineeName: string,
  ): Promise<{ sent: boolean; providerConfigured: boolean; error?: string }> {
    return this.sendApprovalEmail(
      email,
      traineeName,
      'Trainee',
      'You can now access the Trainee Portal to complete your onboarding, enroll in courses, and take assessments.',
    );
  }
}
