import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DigiLockerVerificationStatus, Role } from '@prisma/client';
import * as crypto from 'crypto';
import { DigiLockerCryptoService } from './digilocker-crypto.service';
import { DigiLockerVerificationService } from './digilocker-verification.service';
import { DigiLockerService } from './digilocker.service';

describe('DigiLockerVerificationService & DigiLockerService', () => {
  const encryptionKey = crypto.randomBytes(32).toString('hex');
  const mockConfig = new ConfigService({
    digilocker: {
      baseUrl: 'http://localhost:3001',
      tokenEncryptionKey: encryptionKey,
    },
  });

  let cryptoService: DigiLockerCryptoService;
  let prisma: any;
  let storage: any;
  let oidcService: any;
  let eventsService: any;
  let verificationService: DigiLockerVerificationService;
  let digiLockerService: DigiLockerService;

  const sampleDoc = {
    id: 'doc-1',
    userId: 'user-1',
    providerUri: 'in.edu.demouniv-DEGREE-CERT-001',
    certificateId: 'CERT-001',
    name: 'Bachelor of Technology',
    doctype: 'DEGREE',
    issuerId: 'ISS-001',
    issuerName: 'Demo University (Simulated)',
    providerStatus: 'ISSUED',
    connection: { providerSubject: 'dl-sub-1' },
  };

  function buildAcademicXml(overrides: {
    status?: string;
    name?: string;
    certId?: string;
    marksTotal?: string;
    grade?: string;
  } = {}) {
    return `<?xml version="1.0" encoding="UTF-8"?>
      <Certificate name="Bachelor of Technology" type="DEGREE" number="001" certificateId="${overrides.certId ?? 'CERT-001'}" issueDate="2025-05-20" status="${overrides.status ?? 'A'}">
        <IssuedBy><Organization name="Demo University (Simulated)" code="ISS-001"/></IssuedBy>
        <IssuedTo><Person name="${overrides.name ?? 'Aarav Sharma'}" dob="15-05-2001"/></IssuedTo>
        <CertificateData>
          <Examination name="Final" month="MAY" year="2025"/>
          <Performance result="PASS" marksTotal="${overrides.marksTotal ?? '875'}" marksMax="1000" cgpa="8.92" grade="${overrides.grade ?? 'A+'}"/>
        </CertificateData>
      </Certificate>`;
  }

  function buildPullDocXml(academicXml: string | null) {
    if (!academicXml) {
      return `<?xml version="1.0" encoding="UTF-8"?><PullDocResponse><ResponseStatus Status="0" ts="2025-05-20" txn="1"/></PullDocResponse>`;
    }
    const b64 = Buffer.from(academicXml, 'utf8').toString('base64');
    return `<?xml version="1.0" encoding="UTF-8"?><PullDocResponse><ResponseStatus Status="1" ts="2025-05-20" txn="1"/><DocDetails><DataContent>${b64}</DataContent></DocDetails></PullDocResponse>`;
  }

  const validPdfBuffer = Buffer.from('%PDF-1.4\n%simulated\n%%EOF');
  const matchingPdfText = [
    'Demo University (Simulated)',
    'Bachelor of Technology',
    'Certificate ID: CERT-001',
    'Student Name: Aarav Sharma',
    'Issue Date: 2025-05-20',
    'Marks: 875 / 1000',
    'CGPA: 8.92',
    'Grade: A+',
    'Recorded Status: ISSUED',
  ].join('\n');

  beforeEach(() => {
    cryptoService = new DigiLockerCryptoService(mockConfig);
    eventsService = { emit: jest.fn() };
    storage = {
      getObjectBuffer: jest.fn(async () => validPdfBuffer),
      uploadBuffer: jest.fn(async (key) => ({ key, provider: 'NEON_OBJECT_STORAGE' })),
    };
    oidcService = {
      getValidAccessToken: jest.fn(async () => ({
        accessToken: 'opaque-token-1',
        connection: { id: 'conn-1', providerSubject: 'dl-sub-1' },
      })),
    };
    prisma = {
      $transaction: jest.fn(async (fn) => fn(prisma)),
      digiLockerDocument: {
        findFirst: jest.fn(async () => sampleDoc),
        findUnique: jest.fn(),
        update: jest.fn(async ({ data }) => ({ ...sampleDoc, ...data })),
      },
      profileEvidence: {
        findFirst: jest.fn(async () => ({
          id: 'ev-1',
          userId: 'user-1',
          fileName: 'uploaded.pdf',
          fileUrl: 'evidence/user-1/uploaded.pdf',
          provider: 'Demo University (Simulated)',
        })),
      },
      user: {
        findUnique: jest.fn(async () => ({
          fullName: 'Aarav Sharma',
          email: 'aarav@demo.local',
        })),
      },
      certificateVerificationReport: {
        create: jest.fn(async ({ data }) => ({ id: 'rep-1', ...data })),
        findFirst: jest.fn(async () => null),
        findUnique: jest.fn(),
      },
      digiLockerAuditEvent: {
        create: jest.fn(),
      },
    };

    verificationService = new DigiLockerVerificationService(
      mockConfig,
      prisma,
      storage,
      cryptoService,
      oidcService,
      eventsService,
    );
    digiLockerService = new DigiLockerService(
      prisma,
      storage,
      oidcService,
      verificationService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function mockProviderCalls(xml: string | null, pullDocXml: string) {
    jest.spyOn(global, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input);
      if (url.includes('/oauth2/1/file/')) {
        return {
          ok: true,
          status: 200,
          headers: new Map([['content-type', 'application/pdf']]),
          arrayBuffer: async () => validPdfBuffer,
        } as any;
      }
      if (url.includes('/oauth2/1/xml/')) {
        if (xml === null) {
          return {
            ok: false,
            status: 404,
            text: async () => JSON.stringify({ error: 'issuer_record_not_found' }),
          } as any;
        }
        return {
          ok: true,
          status: 200,
          text: async () => xml,
        } as any;
      }
      if (url.includes('/issuer/pulldoc')) {
        return {
          ok: true,
          status: 200,
          text: async () => pullDocXml,
        } as any;
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
  }

  it('returns VERIFIED_EXACT_MATCH when uploaded PDF, DigiLocker PDF/XML, and issuer record match', async () => {
    jest
      .spyOn(verificationService, 'extractPdfText')
      .mockResolvedValue(matchingPdfText);
    const xml = buildAcademicXml();
    mockProviderCalls(xml, buildPullDocXml(xml));

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.VERIFIED_EXACT_MATCH);
    expect(report.issuerRecordPresent).toBe(true);
    expect(report.pdfBytesMatch).toBe(true);
    expect(report.mismatchedFieldsCount).toBe(0);
    expect(eventsService.emit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'digilocker.verified' }),
    );
  });

  it('returns VERIFIED_FIELDS_MATCH_DIFFERENT_PDF when PDF bytes differ but academic fields & issuer record match', async () => {
    storage.getObjectBuffer.mockResolvedValueOnce(
      Buffer.from('%PDF-1.4\n%different-bytes-copy\n%%EOF'),
    );
    jest
      .spyOn(verificationService, 'extractPdfText')
      .mockResolvedValue(matchingPdfText);
    const xml = buildAcademicXml();
    mockProviderCalls(xml, buildPullDocXml(xml));

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(
      DigiLockerVerificationStatus.VERIFIED_FIELDS_MATCH_DIFFERENT_PDF,
    );
    expect(report.pdfBytesMatch).toBe(false);
    expect(report.academicFieldsMatch).toBe(true);
  });

  it('detects modified marks as MISMATCH_DETECTED', async () => {
    const tamperedPdfText = matchingPdfText.replace('875 / 1000', '990 / 1000');
    jest
      .spyOn(verificationService, 'extractPdfText')
      .mockResolvedValue(tamperedPdfText);
    const xml = buildAcademicXml({ marksTotal: '740' });
    mockProviderCalls(xml, buildPullDocXml(xml));

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.MISMATCH_DETECTED);
    expect(report.mismatchedFieldsCount).toBeGreaterThan(0);
  });

  it('detects incorrect student name as IDENTITY_MISMATCH', async () => {
    const wrongNameText = matchingPdfText.replace('Aarav Sharma', 'Wrong Name');
    jest
      .spyOn(verificationService, 'extractPdfText')
      .mockResolvedValue(wrongNameText);
    const xml = buildAcademicXml({ name: 'Aarav Sharma' });
    mockProviderCalls(xml, buildPullDocXml(xml));

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.IDENTITY_MISMATCH);
  });

  it('detects incorrect certificate number as CERTIFICATE_NUMBER_MISMATCH', async () => {
    const wrongCertText = matchingPdfText.replace('CERT-001', 'CERT-999-WRONG');
    jest
      .spyOn(verificationService, 'extractPdfText')
      .mockResolvedValue(wrongCertText);
    const xml = buildAcademicXml({ certId: 'CERT-001' });
    mockProviderCalls(xml, buildPullDocXml(xml));

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(
      DigiLockerVerificationStatus.CERTIFICATE_NUMBER_MISMATCH,
    );
  });

  it('flags revoked certificates as CERTIFICATE_REVOKED', async () => {
    jest
      .spyOn(verificationService, 'extractPdfText')
      .mockResolvedValue(matchingPdfText);
    const xml = buildAcademicXml({ status: 'R' });
    mockProviderCalls(xml, buildPullDocXml(xml));

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.CERTIFICATE_REVOKED);
    expect(eventsService.emit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'digilocker.revoked' }),
    );
  });

  it('never marks missing issuer record as verified (ISSUER_RECORD_MISSING)', async () => {
    jest
      .spyOn(verificationService, 'extractPdfText')
      .mockResolvedValue(matchingPdfText);
    mockProviderCalls(null, buildPullDocXml(null));

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(
      DigiLockerVerificationStatus.ISSUER_RECORD_MISSING,
    );
    expect(report.issuerRecordPresent).toBe(false);
  });

  it('returns PARSE_ERROR on malformed XML or PDF parse error', async () => {
    jest
      .spyOn(verificationService, 'extractPdfText')
      .mockResolvedValue(matchingPdfText);
    mockProviderCalls('<NotCertificate></NotCertificate>', buildPullDocXml(null));

    const xmlErrReport = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(xmlErrReport.status).toBe(DigiLockerVerificationStatus.PARSE_ERROR);

    jest
      .spyOn(verificationService, 'extractPdfText')
      .mockRejectedValueOnce(new Error('Corrupted PDF'));
    const pdfErrReport = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(pdfErrReport.status).toBe(DigiLockerVerificationStatus.PARSE_ERROR);
  });

  it('blocks cross-trainee access to verification reports and retrieved PDFs', async () => {
    prisma.certificateVerificationReport.findUnique.mockResolvedValueOnce({
      id: 'rep-1',
      userId: 'other-trainee',
    });

    await expect(
      digiLockerService.getVerificationReport('trainee-1', Role.TRAINEE, 'rep-1'),
    ).rejects.toThrow(ForbiddenException);

    prisma.digiLockerDocument.findUnique.mockResolvedValueOnce({
      id: 'doc-1',
      userId: 'other-trainee',
      pdfStorageKey: 'digilocker/other/doc.pdf',
    });

    await expect(
      digiLockerService.getDocumentPdfBuffer('trainee-1', Role.TRAINEE, 'doc-1'),
    ).rejects.toThrow(ForbiddenException);
  });
});
