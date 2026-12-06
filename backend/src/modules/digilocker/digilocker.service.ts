import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DigiLockerConnectionStatus, Role } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { R2StorageService } from '../../storage/r2-storage.service';
import { DigiLockerOidcService } from './digilocker-oidc.service';
import { DigiLockerVerificationService } from './digilocker-verification.service';

@Injectable()
export class DigiLockerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: R2StorageService,
    private readonly oidcService: DigiLockerOidcService,
    private readonly verificationService: DigiLockerVerificationService,
  ) {}

  async getStatus(userId: string) {
    const [connection, selectedDocument, latestReport, documentsCount] =
      await Promise.all([
        this.prisma.digiLockerConnection.findUnique({
          where: { userId },
          select: {
            id: true,
            status: true,
            providerSubject: true,
            providerName: true,
            providerEmail: true,
            grantedScopes: true,
            consentStatus: true,
            tokenExpiresAt: true,
            lastError: true,
            connectedAt: true,
            revokedAt: true,
            updatedAt: true,
          },
        }),
        this.prisma.digiLockerDocument.findFirst({
          where: { userId, isSelected: true },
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
            mimeTypes: true,
            retrievedAt: true,
          },
        }),
        this.prisma.certificateVerificationReport.findFirst({
          where: { userId },
          orderBy: { verifiedAt: 'desc' },
          include: { fieldResults: true },
        }),
        this.prisma.digiLockerDocument.count({ where: { userId } }),
      ]);

    const normalizedStatus =
      connection?.status || DigiLockerConnectionStatus.NOT_CONNECTED;

    return {
      status: normalizedStatus,
      isConnected: normalizedStatus === DigiLockerConnectionStatus.CONNECTED,
      consentStatus: connection?.consentStatus || 'NONE',
      providerName: connection?.providerName || null,
      providerEmail: connection?.providerEmail || null,
      providerSubject: connection?.providerSubject || null,
      grantedScopes: connection?.grantedScopes || null,
      tokenExpiresAt: connection?.tokenExpiresAt?.toISOString() || null,
      connectedAt: connection?.connectedAt?.toISOString() || null,
      revokedAt: connection?.revokedAt?.toISOString() || null,
      lastError: connection?.lastError || null,
      documentsCount,
      selectedDocument: selectedDocument || null,
      latestReport: latestReport || null,
    };
  }

  async getDocuments(userId: string, refresh = true) {
    const docs = refresh
      ? await this.oidcService.syncIssuedDocuments(userId)
      : await this.prisma.digiLockerDocument.findMany({
          where: { userId },
          orderBy: [{ isSelected: 'desc' }, { createdAt: 'desc' }],
        });

    return docs.map((d) => ({
      id: d.id,
      providerUri: d.providerUri,
      certificateId: d.certificateId,
      name: d.name,
      doctype: d.doctype,
      description: d.description,
      issuerId: d.issuerId,
      issuerName: d.issuerName,
      issueDate: d.issueDate,
      providerStatus: d.providerStatus,
      mimeTypes: d.mimeTypes,
      fileSize: d.fileSize,
      isSelected: d.isSelected,
      retrievedAt: d.retrievedAt?.toISOString() || null,
    }));
  }

  async selectDocument(userId: string, documentId: string) {
    const doc = await this.prisma.digiLockerDocument.findFirst({
      where: { id: documentId, userId },
    });
    if (!doc) {
      throw new NotFoundException('DigiLocker document not found for this trainee.');
    }

    const updated = await this.prisma.$transaction(async (prisma) => {
      await prisma.digiLockerDocument.updateMany({
        where: { userId },
        data: { isSelected: false },
      });
      const sel = await prisma.digiLockerDocument.update({
        where: { id: doc.id },
        data: { isSelected: true },
      });
      await prisma.digiLockerAuditEvent.create({
        data: {
          userId,
          action: 'DOCUMENT_SELECTED',
          status: 'SUCCESS',
          details: { documentId: doc.id, providerUri: doc.providerUri },
        },
      });
      return sel;
    });

    return {
      id: updated.id,
      providerUri: updated.providerUri,
      certificateId: updated.certificateId,
      name: updated.name,
      doctype: updated.doctype,
      issuerId: updated.issuerId,
      issuerName: updated.issuerName,
      issueDate: updated.issueDate,
      providerStatus: updated.providerStatus,
      isSelected: updated.isSelected,
    };
  }

  async verifyDocument(userId: string, documentId: string, evidenceId?: string) {
    // Prevent duplicate concurrent verifications on same document within 3 seconds
    const recent = await this.prisma.certificateVerificationReport.findFirst({
      where: {
        userId,
        digiLockerDocumentId: documentId,
        verifiedAt: { gt: new Date(Date.now() - 3000) },
      },
      include: { fieldResults: true },
      orderBy: { verifiedAt: 'desc' },
    });
    if (recent) {
      return recent;
    }

    return this.verificationService.verifyDocument(userId, documentId, evidenceId);
  }

  async getVerificationReport(
    requesterId: string,
    requesterRole: Role,
    reportId: string,
  ) {
    const report = await this.prisma.certificateVerificationReport.findUnique({
      where: { id: reportId },
      include: {
        fieldResults: true,
        evidence: {
          select: {
            id: true,
            fileName: true,
            provider: true,
            year: true,
            verificationStatus: true,
            createdAt: true,
          },
        },
        digiLockerDocument: {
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
            retrievedAt: true,
          },
        },
      },
    });

    if (!report) {
      throw new NotFoundException('Verification report not found.');
    }
    if (requesterRole !== Role.ADMIN && report.userId !== requesterId) {
      throw new ForbiddenException('You are not authorized to view this verification report.');
    }

    return report;
  }

  async getDocumentPdfBuffer(
    requesterId: string,
    requesterRole: Role,
    documentId: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const doc = await this.prisma.digiLockerDocument.findUnique({
      where: { id: documentId },
    });
    if (!doc) {
      throw new NotFoundException('DigiLocker document not found.');
    }
    if (requesterRole !== Role.ADMIN && doc.userId !== requesterId) {
      throw new ForbiddenException('You are not authorized to access this document.');
    }
    if (!doc.pdfStorageKey) {
      throw new NotFoundException('Retrieved DigiLocker PDF has not been stored yet.');
    }
    const buf = await this.storage.getObjectBuffer(doc.pdfStorageKey);
    if (!buf) {
      throw new NotFoundException('Stored DigiLocker PDF is unavailable.');
    }
    return {
      buffer: buf,
      fileName: `${doc.certificateId || doc.doctype || 'digilocker-certificate'}.pdf`,
    };
  }

  async getDocumentXml(
    requesterId: string,
    requesterRole: Role,
    documentId: string,
  ): Promise<string> {
    const doc = await this.prisma.digiLockerDocument.findUnique({
      where: { id: documentId },
    });
    if (!doc) {
      throw new NotFoundException('DigiLocker document not found.');
    }
    if (requesterRole !== Role.ADMIN && doc.userId !== requesterId) {
      throw new ForbiddenException('You are not authorized to access this document.');
    }
    if (!doc.xmlContent) {
      throw new NotFoundException('Academic XML is unavailable for this document.');
    }
    return doc.xmlContent;
  }
}
