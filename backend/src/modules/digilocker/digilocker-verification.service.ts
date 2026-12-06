import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DigiLockerVerificationStatus,
  VerificationFieldStatus,
} from '@prisma/client';
import { XMLParser } from 'fast-xml-parser';
import * as pdfParse from 'pdf-parse';
import { PrismaService } from '../../database/prisma.service';
import { R2StorageService } from '../../storage/r2-storage.service';
import { EventsService } from '../events/events.service';
import { DigiLockerCryptoService } from './digilocker-crypto.service';
import { DigiLockerOidcService } from './digilocker-oidc.service';

interface ParsedCertificateFields {
  certificateNumber?: string;
  studentName?: string;
  issuerName?: string;
  qualification?: string;
  marks?: string;
  cgpa?: string;
  grade?: string;
  issueDate?: string;
  status?: string;
}

interface FieldComparisonInput {
  fieldName: string;
  fieldLabel: string;
  mandatory: boolean;
  uploadedValue?: string | null;
  digiLockerPdfValue?: string | null;
  digiLockerXmlValue?: string | null;
  issuerRecordValue?: string | null;
}

const REQUEST_TIMEOUT_MS = 10_000;

@Injectable()
export class DigiLockerVerificationService {
  private readonly logger = new Logger(DigiLockerVerificationService.name);
  private readonly xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
  });

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly storage: R2StorageService,
    private readonly crypto: DigiLockerCryptoService,
    private readonly oidcService: DigiLockerOidcService,
    private readonly eventsService: EventsService,
  ) {}

  private escapeXml(value: string | number | undefined | null): string {
    if (value === undefined || value === null) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  private normalizeVal(val?: string | null): string {
    return (val || '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  private normalizeStatus(val?: string | null): string {
    const up = (val || '').trim().toUpperCase();
    if (up === 'A' || up === 'ACTIVE' || up === 'ISSUED') return 'ISSUED';
    if (up === 'R' || up === 'REVOKED') return 'REVOKED';
    if (up === 'S' || up === 'SUSPENDED') return 'SUSPENDED';
    return up;
  }

  async extractPdfText(buffer: Buffer): Promise<string> {
    if (!buffer || buffer.length < 5) {
      throw new Error('PDF buffer is empty.');
    }
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new Error('File does not begin with %PDF- signature.');
    }
    const parsed = await pdfParse(buffer);
    return parsed?.text || '';
  }

  parsePdfFields(text: string): ParsedCertificateFields {
    const extract = (pattern: RegExp): string | undefined => {
      const m = text.match(pattern);
      return m?.[1]?.replace(/\s+/g, ' ').trim() || undefined;
    };

    const certNo = extract(/Certificate\s*(?:ID|No|Number)\s*[:#]\s*([^\r\n]+)/i);
    const studentName = extract(/Student\s*Name\s*[:#]\s*([^\r\n]+)/i);
    const issueDate = extract(/Issue\s*Date\s*[:#]\s*([^\r\n]+)/i);
    const marksRaw = extract(/Marks\s*[:#]\s*([^\r\n]+)/i);
    const cgpa = extract(/CGPA\s*[:#]\s*([^\r\n]+)/i);
    const grade = extract(/Grade\s*[:#]\s*([^\r\n]+)/i);
    const status = extract(/(?:Recorded\s*)?Status\s*[:#]\s*([^\r\n]+)/i);

    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const instLine = lines.find(
      (l) =>
        /(university|institute|college|department)/i.test(l) &&
        !/^Note:/i.test(l) &&
        !/^Simulated/i.test(l),
    );
    const qualLine = lines.find(
      (l) =>
        /(bachelor|diploma|certificate|master|b\.tech|b\.sc|technician|competency)/i.test(
          l,
        ) &&
        !/^MOCK DIGILOCKER/i.test(l) &&
        !/^Certificate\s*(?:ID|Type)/i.test(l) &&
        !/^Note:/i.test(l),
    );

    const marksNormalized = marksRaw
      ? marksRaw.replace(/\s*\/\s*/, '/').replace(/\s+N\/A/i, '')
      : undefined;

    return {
      certificateNumber: certNo,
      studentName,
      issuerName: instLine,
      qualification: qualLine,
      marks: marksNormalized === 'N/A' ? undefined : marksNormalized,
      cgpa: cgpa === 'N/A' ? undefined : cgpa,
      grade: grade === 'N/A' ? undefined : grade,
      issueDate,
      status,
    };
  }

  parseAcademicXml(xmlText: string): ParsedCertificateFields & {
    raw: Record<string, any>;
  } {
    const parsed = this.xmlParser.parse(xmlText);
    const cert = parsed?.Certificate;
    if (!cert || typeof cert !== 'object') {
      throw new Error(
        'Missing <Certificate> root element in AcademicCertificate XML.',
      );
    }

    const org = cert?.IssuedBy?.Organization || {};
    const person = cert?.IssuedTo?.Person || {};
    const perf = cert?.CertificateData?.Performance || {};

    const marksTotal = perf['@_marksTotal'];
    const marksMax = perf['@_marksMax'];
    const marks =
      marksTotal && marksMax
        ? `${marksTotal}/${marksMax}`
        : marksTotal
          ? String(marksTotal)
          : undefined;

    return {
      certificateNumber:
        cert['@_certificateId'] ||
        (cert['@_number'] ? String(cert['@_number']) : undefined),
      studentName: person['@_name'] ? String(person['@_name']) : undefined,
      issuerName: org['@_name'] ? String(org['@_name']) : undefined,
      qualification: cert['@_name'] ? String(cert['@_name']) : undefined,
      marks,
      cgpa: perf['@_cgpa'] ? String(perf['@_cgpa']) : undefined,
      grade: perf['@_grade'] ? String(perf['@_grade']) : undefined,
      issueDate: cert['@_issueDate'] ? String(cert['@_issueDate']) : undefined,
      status: this.normalizeStatus(cert['@_status']),
      raw: cert,
    };
  }

  private async fetchIndependentIssuerRecord(
    baseUrl: string,
    uri: string,
    issuerId: string,
    digiLockerSubject: string,
  ): Promise<{
    present: boolean;
    fields?: ParsedCertificateFields;
    pdfSha256?: string;
    error?: string;
  }> {
    const pullDocUrl = `${baseUrl}/issuer/pulldoc`;
    const ts = this.escapeXml(new Date().toISOString());
    const txn = this.escapeXml(`cc-${Date.now()}`);
    const escapedOrgId = this.escapeXml(issuerId);
    const escapedUri = this.escapeXml(uri);
    const escapedSubject = this.escapeXml(digiLockerSubject);

    const xmlBody = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<PullDocRequest ver="1.0" ts="${ts}" txn="${txn}" orgId="${escapedOrgId}" format="both">`,
      '  <DocDetails>',
      `    <URI>${escapedUri}</URI>`,
      `    <DigiLockerId>${escapedSubject}</DigiLockerId>`,
      '  </DocDetails>',
      '</PullDocRequest>',
    ].join('\n');

    try {
      const res = await fetch(pullDocUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/xml',
          Accept: 'application/xml',
        },
        body: xmlBody,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        return { present: false, error: `Issuer endpoint HTTP ${res.status}` };
      }
      const xmlText = await res.text();
      const parsed = this.xmlParser.parse(xmlText);
      const resp = parsed?.PullDocResponse;
      const status = String(resp?.ResponseStatus?.['@_Status'] || '0');
      if (status !== '1') {
        return { present: false };
      }

      const dataContentB64 = resp?.DocDetails?.DataContent;
      const docContentB64 = resp?.DocDetails?.DocContent;

      let fields: ParsedCertificateFields | undefined;
      if (dataContentB64) {
        const decodedXml = Buffer.from(
          String(dataContentB64),
          'base64',
        ).toString('utf8');
        fields = this.parseAcademicXml(decodedXml);
      }

      let pdfSha256: string | undefined;
      if (docContentB64) {
        const pdfBuf = Buffer.from(String(docContentB64), 'base64');
        pdfSha256 = this.crypto.sha256Hex(pdfBuf);
      }

      return {
        present: true,
        fields,
        pdfSha256,
      };
    } catch (err: any) {
      return { present: false, error: err?.message || 'Issuer lookup error' };
    }
  }

  private evaluateField(input: FieldComparisonInput): {
    status: VerificationFieldStatus;
    notes: string;
  } {
    const allValues = [
      input.uploadedValue,
      input.digiLockerPdfValue,
      input.digiLockerXmlValue,
      input.issuerRecordValue,
    ].filter((v): v is string => Boolean(v && v.trim()));

    if (allValues.length === 0) {
      return {
        status: VerificationFieldStatus.MISSING,
        notes: input.mandatory
          ? 'Mandatory field is missing across all certificate sources.'
          : 'Not applicable or unavailable in certificate sources.',
      };
    }

    const authoritativeValues = [
      input.digiLockerXmlValue,
      input.issuerRecordValue,
    ].filter((v): v is string => Boolean(v && v.trim()));

    if (input.mandatory && authoritativeValues.length === 0) {
      return {
        status: VerificationFieldStatus.MISSING,
        notes: 'Mandatory field is missing from DigiLocker XML / issuer record.',
      };
    }

    if (allValues.length < 2) {
      return {
        status: VerificationFieldStatus.MISSING,
        notes: input.mandatory
          ? 'Insufficient sources to confirm mandatory field.'
          : 'Available in only one source; cannot cross-verify.',
      };
    }

    const compactSet = new Set(
      allValues.map((c) => this.normalizeVal(c).replace(/\s+/g, '')),
    );
    if (compactSet.size === 1) {
      return {
        status: VerificationFieldStatus.MATCHED,
        notes: 'Consistent across available sources.',
      };
    }

    return {
      status: VerificationFieldStatus.MISMATCHED,
      notes: 'Discrepancy detected between sources.',
    };
  }

  async verifyDocument(
    userId: string,
    documentId: string,
    evidenceId?: string,
  ) {
    const doc = await this.prisma.digiLockerDocument.findFirst({
      where: { id: documentId, userId },
      include: { connection: true },
    });

    if (!doc) {
      throw new NotFoundException('Selected DigiLocker document not found.');
    }

    const { accessToken, connection } =
      await this.oidcService.getValidAccessToken(userId);
    const baseUrl =
      this.configService.get<string>('digilocker.baseUrl') ||
      'http://localhost:3001';

    // 1. Validate trainee's uploaded certificate (Input A - mandatory)
    const evidence = evidenceId
      ? await this.prisma.profileEvidence.findFirst({
          where: { id: evidenceId, userId },
        })
      : await this.prisma.profileEvidence.findFirst({
          where: { userId },
          orderBy: { createdAt: 'desc' },
        });

    if (!evidence || !evidence.fileUrl) {
      return this.persistFailureReport({
        userId,
        doc,
        status: DigiLockerVerificationStatus.MISMATCH_DETECTED,
        summary:
          'Uploaded certificate is missing. Please upload your certificate in Step 2 before running verification.',
        errorDetails: 'UPLOADED_CERTIFICATE_MISSING',
      });
    }

    let uploadedBuffer: Buffer | null = null;
    try {
      uploadedBuffer = await this.storage.getObjectBuffer(evidence.fileUrl);
    } catch (err: any) {
      return this.persistFailureReport({
        userId,
        evidenceId: evidence.id,
        doc,
        uploadedFileName: evidence.fileName,
        status: DigiLockerVerificationStatus.PARSE_ERROR,
        summary: 'Uploaded certificate file could not be read from storage.',
        errorDetails: err?.message || 'UPLOADED_FILE_UNREADABLE',
      });
    }

    if (!uploadedBuffer || uploadedBuffer.length === 0) {
      return this.persistFailureReport({
        userId,
        evidenceId: evidence.id,
        doc,
        uploadedFileName: evidence.fileName,
        status: DigiLockerVerificationStatus.PARSE_ERROR,
        summary: 'Uploaded certificate file is missing or empty in storage.',
        errorDetails: 'UPLOADED_FILE_UNREADABLE',
      });
    }

    const uploadedSha256 = this.crypto.sha256Hex(uploadedBuffer);
    let uploadedFields: ParsedCertificateFields = {};
    const isPdfSignature =
      uploadedBuffer.subarray(0, 5).toString('ascii') === '%PDF-';

    if (!isPdfSignature) {
      return this.persistFailureReport({
        userId,
        evidenceId: evidence.id,
        doc,
        uploadedFileName: evidence.fileName,
        uploadedSha256,
        status: DigiLockerVerificationStatus.PARSE_ERROR,
        summary: 'Uploaded certificate must be a valid PDF file.',
        errorDetails: 'UPLOADED_INVALID_PDF',
      });
    }

    try {
      const uploadedText = await this.extractPdfText(uploadedBuffer);
      if (!uploadedText || !uploadedText.trim()) {
        return this.persistFailureReport({
          userId,
          evidenceId: evidence.id,
          doc,
          uploadedFileName: evidence.fileName,
          uploadedSha256,
          status: DigiLockerVerificationStatus.PARSE_ERROR,
          summary: 'Uploaded certificate PDF contains no readable text.',
          errorDetails: 'UPLOADED_PDF_EMPTY_TEXT',
        });
      }
      uploadedFields = this.parsePdfFields(uploadedText);
    } catch (err: any) {
      return this.persistFailureReport({
        userId,
        evidenceId: evidence.id,
        doc,
        uploadedFileName: evidence.fileName,
        uploadedSha256,
        status: DigiLockerVerificationStatus.PARSE_ERROR,
        summary: 'Uploaded certificate PDF is unreadable or corrupted.',
        errorDetails: err?.message || 'UPLOADED_PDF_PARSE_ERROR',
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true, email: true },
    });

    // 2. Retrieve DigiLocker PDF (Input B - PDF)
    let dlPdfBuffer: Buffer;
    let dlPdfSha256: string;
    let dlPdfText = '';
    let dlPdfFields: ParsedCertificateFields = {};
    let dlPdfStorageKey: string | null = doc.pdfStorageKey || null;

    try {
      const pdfUrl = `${baseUrl}/oauth2/1/file/${encodeURIComponent(doc.providerUri)}`;
      const pdfRes = await fetch(pdfUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!pdfRes.ok) {
        return this.persistFailureReport({
          userId,
          evidenceId: evidence.id,
          doc,
          uploadedFileName: evidence.fileName,
          uploadedSha256,
          status: DigiLockerVerificationStatus.PROVIDER_ERROR,
          summary: `Mock DigiLocker PDF retrieval failed with HTTP ${pdfRes.status}.`,
          errorDetails: `HTTP ${pdfRes.status} on /oauth2/1/file`,
        });
      }

      const contentType = pdfRes.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('pdf')) {
        return this.persistFailureReport({
          userId,
          evidenceId: evidence.id,
          doc,
          uploadedFileName: evidence.fileName,
          uploadedSha256,
          status: DigiLockerVerificationStatus.PARSE_ERROR,
          summary: `Unexpected content-type '${contentType}' returned for DigiLocker PDF.`,
          errorDetails: `Expected application/pdf, received ${contentType}`,
        });
      }

      dlPdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
      if (dlPdfBuffer.length > 10 * 1024 * 1024) {
        throw new BadRequestException(
          'Retrieved DigiLocker PDF exceeds 10 MB limit.',
        );
      }
      dlPdfSha256 = this.crypto.sha256Hex(dlPdfBuffer);

      try {
        dlPdfText = await this.extractPdfText(dlPdfBuffer);
        dlPdfFields = this.parsePdfFields(dlPdfText);
      } catch (parseErr: any) {
        return this.persistFailureReport({
          userId,
          evidenceId: evidence.id,
          doc,
          uploadedFileName: evidence.fileName,
          uploadedSha256,
          status: DigiLockerVerificationStatus.PARSE_ERROR,
          summary: 'Failed to parse DigiLocker PDF document.',
          errorDetails: parseErr?.message || 'PDF parse failure',
        });
      }

      try {
        const key = `digilocker/${userId}/${doc.id}-${dlPdfSha256.slice(0, 12)}.pdf`;
        const stored = await this.storage.uploadBuffer(
          key,
          dlPdfBuffer,
          'application/pdf',
        );
        dlPdfStorageKey = stored.key;
      } catch (storageErr: any) {
        this.logger.warn(
          `Object storage save skipped/failed for DigiLocker PDF: ${storageErr?.message}`,
        );
      }
    } catch (err: any) {
      return this.persistFailureReport({
        userId,
        evidenceId: evidence.id,
        doc,
        uploadedFileName: evidence.fileName,
        uploadedSha256,
        status: DigiLockerVerificationStatus.PROVIDER_ERROR,
        summary: 'Unable to retrieve certificate PDF from Mock DigiLocker.',
        errorDetails: err?.message || 'Provider error',
      });
    }

    // 3. Retrieve DigiLocker XML (Input B - XML) with explicit status handling
    let dlXmlText: string | null = null;
    let dlXmlFields: ParsedCertificateFields = {};
    let xmlMissingIssuerRecord = false;

    try {
      const xmlUrl = `${baseUrl}/oauth2/1/xml/${encodeURIComponent(doc.providerUri)}`;
      const xmlRes = await fetch(xmlUrl, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/xml, application/json',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (xmlRes.status === 404) {
        const errBody = await xmlRes.text();
        if (errBody.includes('issuer_record_not_found')) {
          xmlMissingIssuerRecord = true;
        } else {
          return this.persistFailureReport({
            userId,
            evidenceId: evidence.id,
            doc,
            uploadedFileName: evidence.fileName,
            uploadedSha256,
            status: DigiLockerVerificationStatus.ISSUER_RECORD_MISSING,
            summary: 'DigiLocker XML document or issuer record was not found (HTTP 404).',
            errorDetails: 'HTTP 404 on /oauth2/1/xml',
          });
        }
      } else if (xmlRes.status === 401 || xmlRes.status === 403) {
        return this.persistFailureReport({
          userId,
          evidenceId: evidence.id,
          doc,
          uploadedFileName: evidence.fileName,
          uploadedSha256,
          status: DigiLockerVerificationStatus.PROVIDER_ERROR,
          summary: `Authentication or permission error while retrieving DigiLocker XML (HTTP ${xmlRes.status}).`,
          errorDetails: `HTTP ${xmlRes.status} on /oauth2/1/xml`,
        });
      } else if (!xmlRes.ok) {
        return this.persistFailureReport({
          userId,
          evidenceId: evidence.id,
          doc,
          uploadedFileName: evidence.fileName,
          uploadedSha256,
          status: DigiLockerVerificationStatus.PROVIDER_ERROR,
          summary: `Mock DigiLocker XML endpoint returned server error (HTTP ${xmlRes.status}).`,
          errorDetails: `HTTP ${xmlRes.status} on /oauth2/1/xml`,
        });
      } else {
        dlXmlText = await xmlRes.text();
        try {
          dlXmlFields = this.parseAcademicXml(dlXmlText);
        } catch (err: any) {
          return this.persistFailureReport({
            userId,
            evidenceId: evidence.id,
            doc,
            uploadedFileName: evidence.fileName,
            uploadedSha256,
            status: DigiLockerVerificationStatus.PARSE_ERROR,
            summary: 'Retrieved DigiLocker XML could not be parsed cleanly.',
            errorDetails: err?.message || 'Invalid AcademicCertificate XML',
          });
        }
      }
    } catch (err: any) {
      return this.persistFailureReport({
        userId,
        evidenceId: evidence.id,
        doc,
        uploadedFileName: evidence.fileName,
        uploadedSha256,
        status: DigiLockerVerificationStatus.PROVIDER_ERROR,
        summary: 'Unable to retrieve certificate XML from Mock DigiLocker.',
        errorDetails: err?.message || 'XML retrieval error',
      });
    }

    // 4. Retrieve Independent Issuer Verification Record (Input C)
    const issuerLookup = await this.fetchIndependentIssuerRecord(
      baseUrl,
      doc.providerUri,
      doc.issuerId,
      connection.providerSubject || '',
    );

    const issuerPresent =
      issuerLookup.present &&
      !xmlMissingIssuerRecord &&
      Boolean(issuerLookup.fields);
    const issuerFields = issuerLookup.fields || {};

    await this.prisma.digiLockerDocument.update({
      where: { id: doc.id },
      data: {
        isSelected: true,
        pdfStorageKey: dlPdfStorageKey,
        pdfSha256: dlPdfSha256,
        pdfExtractedText: dlPdfText,
        xmlContent: dlXmlText,
        xmlParsedData: dlXmlFields as any,
        providerStatus:
          issuerFields.status || dlXmlFields.status || doc.providerStatus,
        retrievedAt: new Date(),
      },
    });

    // 5. Three-way PDF SHA-256 hash comparison
    const uploadedVsDigiLockerPdfMatch = Boolean(
      uploadedSha256 && dlPdfSha256 && uploadedSha256 === dlPdfSha256,
    );
    const uploadedVsIssuerPdfMatch = issuerLookup.pdfSha256
      ? uploadedSha256 === issuerLookup.pdfSha256
      : null;
    const digiLockerVsIssuerPdfMatch = issuerLookup.pdfSha256
      ? dlPdfSha256 === issuerLookup.pdfSha256
      : null;

    // 6. Field-by-field comparison across Inputs A, B, and C
    const comparisons: FieldComparisonInput[] = [
      {
        fieldName: 'studentName',
        fieldLabel: 'Student Full Name',
        mandatory: true,
        uploadedValue: uploadedFields.studentName || user?.fullName || null,
        digiLockerPdfValue: dlPdfFields.studentName || null,
        digiLockerXmlValue: dlXmlFields.studentName || null,
        issuerRecordValue: issuerFields.studentName || null,
      },
      {
        fieldName: 'certificateNumber',
        fieldLabel: 'Certificate Number / ID',
        mandatory: true,
        uploadedValue: uploadedFields.certificateNumber || null,
        digiLockerPdfValue:
          dlPdfFields.certificateNumber || doc.certificateId || null,
        digiLockerXmlValue: dlXmlFields.certificateNumber || null,
        issuerRecordValue: issuerFields.certificateNumber || null,
      },
      {
        fieldName: 'issuerName',
        fieldLabel: 'Institution / Issuer Name',
        mandatory: true,
        uploadedValue:
          uploadedFields.issuerName ||
          (evidence.provider && evidence.provider !== 'Not provided'
            ? evidence.provider
            : null),
        digiLockerPdfValue: dlPdfFields.issuerName || doc.issuerName || null,
        digiLockerXmlValue: dlXmlFields.issuerName || null,
        issuerRecordValue: issuerFields.issuerName || null,
      },
      {
        fieldName: 'qualification',
        fieldLabel: 'Qualification / Course',
        mandatory: true,
        uploadedValue: uploadedFields.qualification || null,
        digiLockerPdfValue: dlPdfFields.qualification || doc.name || null,
        digiLockerXmlValue: dlXmlFields.qualification || null,
        issuerRecordValue: issuerFields.qualification || null,
      },
      {
        fieldName: 'issueDate',
        fieldLabel: 'Issue Date',
        mandatory: true,
        uploadedValue: uploadedFields.issueDate || null,
        digiLockerPdfValue: dlPdfFields.issueDate || null,
        digiLockerXmlValue: dlXmlFields.issueDate || null,
        issuerRecordValue: issuerFields.issueDate || null,
      },
      {
        fieldName: 'marks',
        fieldLabel: 'Marks',
        mandatory: false,
        uploadedValue: uploadedFields.marks || null,
        digiLockerPdfValue: dlPdfFields.marks || null,
        digiLockerXmlValue: dlXmlFields.marks || null,
        issuerRecordValue: issuerFields.marks || null,
      },
      {
        fieldName: 'cgpa',
        fieldLabel: 'CGPA',
        mandatory: false,
        uploadedValue: uploadedFields.cgpa || null,
        digiLockerPdfValue: dlPdfFields.cgpa || null,
        digiLockerXmlValue: dlXmlFields.cgpa || null,
        issuerRecordValue: issuerFields.cgpa || null,
      },
      {
        fieldName: 'grade',
        fieldLabel: 'Grade',
        mandatory: false,
        uploadedValue: uploadedFields.grade || null,
        digiLockerPdfValue: dlPdfFields.grade || null,
        digiLockerXmlValue: dlXmlFields.grade || null,
        issuerRecordValue: issuerFields.grade || null,
      },
      {
        fieldName: 'documentStatus',
        fieldLabel: 'Document Status',
        mandatory: false,
        uploadedValue: uploadedFields.status
          ? this.normalizeStatus(uploadedFields.status)
          : null,
        digiLockerPdfValue: dlPdfFields.status
          ? this.normalizeStatus(dlPdfFields.status)
          : null,
        digiLockerXmlValue: dlXmlFields.status || null,
        issuerRecordValue: issuerFields.status || null,
      },
    ];

    const fieldResults = comparisons.map((c) => {
      const evaluated = this.evaluateField(c);
      return {
        ...c,
        status: evaluated.status,
        notes: evaluated.notes,
      };
    });

    const matchedFieldsCount = fieldResults.filter(
      (f) => f.status === VerificationFieldStatus.MATCHED,
    ).length;
    const mismatchedFieldsCount = fieldResults.filter(
      (f) => f.status === VerificationFieldStatus.MISMATCHED,
    ).length;
    const missingFieldsCount = fieldResults.filter(
      (f) => f.status === VerificationFieldStatus.MISSING,
    ).length;
    const mandatoryMissingFields = fieldResults.filter(
      (f, idx) =>
        comparisons[idx].mandatory &&
        f.status === VerificationFieldStatus.MISSING,
    );

    const effectiveStatus = this.normalizeStatus(
      issuerFields.status ||
        dlXmlFields.status ||
        dlPdfFields.status ||
        doc.providerStatus,
    );
    const isRevoked = effectiveStatus === 'REVOKED';

    const pdfBytesMatch =
      uploadedVsDigiLockerPdfMatch &&
      uploadedVsIssuerPdfMatch === true &&
      digiLockerVsIssuerPdfMatch === true;

    const nameMismatch =
      fieldResults.find((f) => f.fieldName === 'studentName')?.status ===
      VerificationFieldStatus.MISMATCHED;
    const certNoMismatch =
      fieldResults.find((f) => f.fieldName === 'certificateNumber')?.status ===
      VerificationFieldStatus.MISMATCHED;

    let finalStatus: DigiLockerVerificationStatus;
    let summary: string;

    if (isRevoked) {
      finalStatus = DigiLockerVerificationStatus.CERTIFICATE_REVOKED;
      summary = 'The issuing institution has revoked this certificate.';
    } else if (!issuerPresent) {
      finalStatus = DigiLockerVerificationStatus.ISSUER_RECORD_MISSING;
      summary = 'Independent issuer verification record is unavailable.';
    } else if (digiLockerVsIssuerPdfMatch === false) {
      finalStatus = DigiLockerVerificationStatus.MISMATCH_DETECTED;
      summary =
        'DigiLocker PDF hash does not match the independent issuer PDF hash.';
    } else if (nameMismatch) {
      finalStatus = DigiLockerVerificationStatus.IDENTITY_MISMATCH;
      summary =
        'Student identity/name mismatch detected across certificate sources.';
    } else if (certNoMismatch) {
      finalStatus = DigiLockerVerificationStatus.CERTIFICATE_NUMBER_MISMATCH;
      summary = 'Certificate ID / number mismatch detected across sources.';
    } else if (mismatchedFieldsCount > 0) {
      finalStatus = DigiLockerVerificationStatus.MISMATCH_DETECTED;
      summary = `Academic field discrepancy detected (${mismatchedFieldsCount} mismatched field(s)).`;
    } else if (mandatoryMissingFields.length > 0) {
      finalStatus = DigiLockerVerificationStatus.MISMATCH_DETECTED;
      summary = `Incomplete evidence: mandatory field(s) missing (${mandatoryMissingFields
        .map((f) => f.fieldLabel)
        .join(', ')}).`;
    } else if (pdfBytesMatch) {
      finalStatus = DigiLockerVerificationStatus.VERIFIED_EXACT_MATCH;
      summary =
        'Exact document match: uploaded PDF, DigiLocker PDF/XML, and independent issuer record match.';
    } else {
      finalStatus =
        DigiLockerVerificationStatus.VERIFIED_FIELDS_MATCH_DIFFERENT_PDF;
      summary = !issuerLookup.pdfSha256
        ? 'Certificate fields match, but exact PDF byte-level match could not be confirmed because the independent issuer PDF hash is unavailable.'
        : 'PDF files differ, but the available certificate fields match.';
    }

    const academicFieldsMatch =
      issuerPresent &&
      !isRevoked &&
      mismatchedFieldsCount === 0 &&
      mandatoryMissingFields.length === 0 &&
      digiLockerVsIssuerPdfMatch !== false;

    const report = await this.prisma.$transaction(async (prisma) => {
      const created = await prisma.certificateVerificationReport.create({
        data: {
          userId,
          evidenceId: evidence.id,
          digiLockerDocumentId: doc.id,
          status: finalStatus,
          summary,
          uploadedFileName: evidence.fileName,
          uploadedFileSha256: uploadedSha256,
          digiLockerUri: doc.providerUri,
          certificateNumber:
            issuerFields.certificateNumber ||
            dlXmlFields.certificateNumber ||
            doc.certificateId ||
            null,
          issuerId: doc.issuerId,
          issuerName: doc.issuerName,
          issuerRecordPresent: issuerPresent,
          issuerRecordStatus: issuerPresent
            ? issuerFields.status || 'ISSUED'
            : 'MISSING',
          revocationStatus: effectiveStatus || 'UNKNOWN',
          pdfBytesMatch,
          academicFieldsMatch,
          matchedFieldsCount,
          mismatchedFieldsCount,
          missingFieldsCount,
          evidenceRefs: {
            uploadedEvidenceId: evidence.id,
            digiLockerDocumentId: doc.id,
            digiLockerPdfStorageKey: dlPdfStorageKey,
            uploadedFileSha256: uploadedSha256,
            digiLockerPdfSha256: dlPdfSha256,
            issuerRecordPdfSha256: issuerLookup.pdfSha256 || null,
            uploadedVsDigiLockerPdfMatch,
            uploadedVsIssuerPdfMatch,
            digiLockerVsIssuerPdfMatch,
          },
          fieldResults: {
            create: fieldResults.map((f) => ({
              fieldName: f.fieldName,
              fieldLabel: f.fieldLabel,
              uploadedValue: f.uploadedValue ?? null,
              digiLockerPdfValue: f.digiLockerPdfValue ?? null,
              digiLockerXmlValue: f.digiLockerXmlValue ?? null,
              issuerRecordValue: f.issuerRecordValue ?? null,
              status: f.status,
              notes: f.notes,
            })),
          },
        },
        include: { fieldResults: true },
      });

      await prisma.digiLockerAuditEvent.create({
        data: {
          userId,
          action: 'CERTIFICATE_VERIFIED',
          status: finalStatus,
          details: {
            reportId: created.id,
            documentUri: doc.providerUri,
            issuerRecordPresent: issuerPresent,
            mismatchedFieldsCount,
            missingFieldsCount,
          },
        },
      });

      return created;
    });

    this.eventsService.emit({
      type: isRevoked ? 'digilocker.revoked' : 'digilocker.verified',
      entityId: report.id,
      targetUserIds: [userId],
      targetRoles: ['ADMIN'],
    });

    return report;
  }

  private async persistFailureReport(params: {
    userId: string;
    evidenceId?: string;
    doc: any;
    uploadedFileName?: string;
    uploadedSha256?: string | null;
    status: DigiLockerVerificationStatus;
    summary: string;
    errorDetails: string;
  }) {
    const report = await this.prisma.$transaction(async (prisma) => {
      const created = await prisma.certificateVerificationReport.create({
        data: {
          userId: params.userId,
          evidenceId: params.evidenceId || null,
          digiLockerDocumentId: params.doc.id,
          status: params.status,
          summary: params.summary,
          uploadedFileName: params.uploadedFileName || null,
          uploadedFileSha256: params.uploadedSha256 || null,
          digiLockerUri: params.doc.providerUri,
          certificateNumber: params.doc.certificateId || null,
          issuerId: params.doc.issuerId,
          issuerName: params.doc.issuerName,
          issuerRecordPresent: false,
          issuerRecordStatus: 'UNAVAILABLE',
          revocationStatus: params.doc.providerStatus || 'UNKNOWN',
          pdfBytesMatch: false,
          academicFieldsMatch: false,
          errorDetails: params.errorDetails,
        },
        include: { fieldResults: true },
      });

      await prisma.digiLockerAuditEvent.create({
        data: {
          userId: params.userId,
          action: 'CERTIFICATE_VERIFICATION_FAILED',
          status: params.status,
          details: { reportId: created.id, error: params.errorDetails },
        },
      });

      return created;
    });

    this.eventsService.emit({
      type: 'digilocker.verified',
      entityId: report.id,
      targetUserIds: [params.userId],
      targetRoles: ['ADMIN'],
    });

    return report;
  }
}
