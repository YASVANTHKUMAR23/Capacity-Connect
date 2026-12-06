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
    issueDate?: string;
  } = {}) {
    const issueDateAttr =
      overrides.issueDate === ''
        ? ''
        : `issueDate="${overrides.issueDate ?? '2025-05-20'}"`;
    return `<?xml version="1.0" encoding="UTF-8"?>
      <Certificate name="Bachelor of Technology" type="DEGREE" number="001" certificateId="${overrides.certId ?? 'CERT-001'}" ${issueDateAttr} status="${overrides.status ?? 'A'}">
        <IssuedBy><Organization name="Demo University (Simulated)" code="ISS-001"/></IssuedBy>
        <IssuedTo><Person name="${overrides.name ?? 'Aarav Sharma'}" dob="15-05-2001"/></IssuedTo>
        <CertificateData>
          <Examination name="Final" month="MAY" year="2025"/>
          <Performance result="PASS" marksTotal="${overrides.marksTotal ?? '875'}" marksMax="1000" cgpa="8.92" grade="${overrides.grade ?? 'A+'}"/>
        </CertificateData>
      </Certificate>`;
  }

  const validPdfBuffer = Buffer.from('%PDF-1.4\n%simulated\n%%EOF');
  const differentPdfBuffer = Buffer.from('%PDF-1.4\n%different-bytes-copy\n%%EOF');

  function buildPullDocXml(
    academicXml: string | null,
    pdfBuffer: Buffer = validPdfBuffer,
  ) {
    if (!academicXml) {
      return `<?xml version="1.0" encoding="UTF-8"?><PullDocResponse><ResponseStatus Status="0" ts="2025-05-20" txn="1"/></PullDocResponse>`;
    }
    const dataB64 = Buffer.from(academicXml, 'utf8').toString('base64');
    const docB64 = pdfBuffer.toString('base64');
    return `<?xml version="1.0" encoding="UTF-8"?><PullDocResponse><ResponseStatus Status="1" ts="2025-05-20" txn="1"/><DocDetails><DocContent>${docB64}</DocContent><DataContent>${dataB64}</DataContent></DocDetails></PullDocResponse>`;
  }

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

  function mockProviderCalls(options: {
    pdfStatus?: number;
    pdfBuffer?: Buffer;
    xmlStatus?: number;
    xmlBody?: string | null;
    pullDocXml?: string;
  }) {
    jest.spyOn(global, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input);
      if (url.includes('/oauth2/1/file/')) {
        const status = options.pdfStatus ?? 200;
        if (status !== 200) {
          return { ok: false, status } as any;
        }
        return {
          ok: true,
          status: 200,
          headers: new Map([['content-type', 'application/pdf']]),
          arrayBuffer: async () => options.pdfBuffer ?? validPdfBuffer,
        } as any;
      }
      if (url.includes('/oauth2/1/xml/')) {
        const status = options.xmlStatus ?? (options.xmlBody === null ? 404 : 200);
        if (status === 404) {
          return {
            ok: false,
            status: 404,
            text: async () => JSON.stringify({ error: 'issuer_record_not_found' }),
          } as any;
        }
        if (status >= 400) {
          return {
            ok: false,
            status,
            text: async () => JSON.stringify({ error: 'provider_error' }),
          } as any;
        }
        return {
          ok: true,
          status: 200,
          text: async () => options.xmlBody ?? buildAcademicXml(),
        } as any;
      }
      if (url.includes('/issuer/pulldoc')) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            options.pullDocXml ?? buildPullDocXml(options.xmlBody ?? buildAcademicXml()),
        } as any;
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
  }

  it('1. verifies a valid matching certificate (VERIFIED_EXACT_MATCH)', async () => {
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(matchingPdfText);
    const xml = buildAcademicXml();
    mockProviderCalls({ xmlBody: xml, pullDocXml: buildPullDocXml(xml) });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.VERIFIED_EXACT_MATCH);
    expect(report.issuerRecordPresent).toBe(true);
    expect(report.pdfBytesMatch).toBe(true);
    expect(report.mismatchedFieldsCount).toBe(0);
    expect(eventsService.emit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'digilocker.verified' }),
    );
  });

  it('2. fails verification when uploaded certificate is missing', async () => {
    prisma.profileEvidence.findFirst.mockResolvedValueOnce(null);

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.MISMATCH_DETECTED);
    expect(report.errorDetails).toBe('UPLOADED_CERTIFICATE_MISSING');
  });

  it('3. fails verification when uploaded certificate is unreadable', async () => {
    storage.getObjectBuffer.mockResolvedValueOnce(null);

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.PARSE_ERROR);
    expect(report.errorDetails).toBe('UPLOADED_FILE_UNREADABLE');
  });

  it('4. fails verification when mandatory academic fields are missing', async () => {
    const noIssueDatePdf = matchingPdfText.replace('Issue Date: 2025-05-20\n', '');
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(noIssueDatePdf);
    const xmlNoDate = buildAcademicXml({ issueDate: '' });
    mockProviderCalls({
      xmlBody: xmlNoDate,
      pullDocXml: buildPullDocXml(xmlNoDate),
    });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.MISMATCH_DETECTED);
    expect(report.summary).toContain('mandatory field');
  });

  it('5. detects student name mismatch (IDENTITY_MISMATCH)', async () => {
    const wrongNameText = matchingPdfText.replace('Aarav Sharma', 'Wrong Name');
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(wrongNameText);
    const xml = buildAcademicXml({ name: 'Aarav Sharma' });
    mockProviderCalls({ xmlBody: xml, pullDocXml: buildPullDocXml(xml) });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.IDENTITY_MISMATCH);
  });

  it('6. detects certificate number mismatch (CERTIFICATE_NUMBER_MISMATCH)', async () => {
    const wrongCertText = matchingPdfText.replace('CERT-001', 'CERT-999-WRONG');
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(wrongCertText);
    const xml = buildAcademicXml({ certId: 'CERT-001' });
    mockProviderCalls({ xmlBody: xml, pullDocXml: buildPullDocXml(xml) });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(
      DigiLockerVerificationStatus.CERTIFICATE_NUMBER_MISMATCH,
    );
  });

  it('7. detects marks mismatch (MISMATCH_DETECTED)', async () => {
    const tamperedPdfText = matchingPdfText.replace('875 / 1000', '990 / 1000');
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(tamperedPdfText);
    const xml = buildAcademicXml({ marksTotal: '740' });
    mockProviderCalls({ xmlBody: xml, pullDocXml: buildPullDocXml(xml) });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.MISMATCH_DETECTED);
    expect(report.mismatchedFieldsCount).toBeGreaterThan(0);
  });

  it('8. reports VERIFIED_FIELDS_MATCH_DIFFERENT_PDF when PDF hashes differ but academic fields match', async () => {
    storage.getObjectBuffer.mockResolvedValueOnce(differentPdfBuffer);
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(matchingPdfText);
    const xml = buildAcademicXml();
    mockProviderCalls({ xmlBody: xml, pullDocXml: buildPullDocXml(xml) });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(
      DigiLockerVerificationStatus.VERIFIED_FIELDS_MATCH_DIFFERENT_PDF,
    );
    expect(report.summary).toBe(
      'PDF files differ, but the available certificate fields match.',
    );
    expect(report.pdfBytesMatch).toBe(false);
    expect(report.academicFieldsMatch).toBe(true);
  });

  it('9. detects issuer PDF hash mismatch against DigiLocker PDF', async () => {
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(matchingPdfText);
    const xml = buildAcademicXml();
    mockProviderCalls({
      xmlBody: xml,
      pullDocXml: buildPullDocXml(xml, differentPdfBuffer),
    });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.MISMATCH_DETECTED);
    expect((report.evidenceRefs as any).digiLockerVsIssuerPdfMatch).toBe(false);
  });

  it('10. never marks missing issuer record as verified (ISSUER_RECORD_MISSING)', async () => {
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(matchingPdfText);
    mockProviderCalls({ xmlBody: null, pullDocXml: buildPullDocXml(null) });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(
      DigiLockerVerificationStatus.ISSUER_RECORD_MISSING,
    );
    expect(report.summary).toBe('Independent issuer verification record is unavailable.');
    expect(report.issuerRecordPresent).toBe(false);
  });

  it('11. flags revoked certificates (CERTIFICATE_REVOKED)', async () => {
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(matchingPdfText);
    const xml = buildAcademicXml({ status: 'R' });
    mockProviderCalls({ xmlBody: xml, pullDocXml: buildPullDocXml(xml) });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.CERTIFICATE_REVOKED);
    expect(eventsService.emit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'digilocker.revoked' }),
    );
  });

  it('12. handles DigiLocker PDF retrieval failure (PROVIDER_ERROR)', async () => {
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(matchingPdfText);
    mockProviderCalls({ pdfStatus: 502 });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.PROVIDER_ERROR);
  });

  it('13. handles XML endpoint HTTP 500 explicitly (PROVIDER_ERROR)', async () => {
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(matchingPdfText);
    mockProviderCalls({ xmlStatus: 500 });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.PROVIDER_ERROR);
    expect(report.summary).toContain('HTTP 500');
  });

  it('14. handles invalid XML response (PARSE_ERROR)', async () => {
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(matchingPdfText);
    mockProviderCalls({ xmlStatus: 200, xmlBody: '<NotCertificate></NotCertificate>' });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.PARSE_ERROR);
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

  it('15. fails when uploaded certificate is missing', async () => {
    prisma.profileEvidence.findFirst.mockResolvedValueOnce(null);

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.MISMATCH_DETECTED);
    expect(report.summary).toContain('Uploaded certificate is missing');
  });

  it('16. fails with PARSE_ERROR when uploaded certificate is unavailable in storage', async () => {
    storage.getObjectBuffer.mockRejectedValueOnce(new Error('Storage object not found'));

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.PARSE_ERROR);
    expect(report.summary).toContain('could not be read from storage');
  });

  it('17. fails with PARSE_ERROR when uploaded certificate is not a valid PDF', async () => {
    storage.getObjectBuffer.mockResolvedValueOnce(Buffer.from('not-a-pdf-file'));

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.PARSE_ERROR);
    expect(report.summary).toContain('must be a valid PDF file');
  });

  it('18. fails with PARSE_ERROR when uploaded PDF contains empty or unreadable text', async () => {
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValueOnce('   \n  ');

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(DigiLockerVerificationStatus.PARSE_ERROR);
    expect(report.summary).toContain('no readable text');
  });

  it('19. does not report VERIFIED_EXACT_MATCH when issuer PDF hash is unavailable', async () => {
    jest.spyOn(verificationService, 'extractPdfText').mockResolvedValue(matchingPdfText);
    mockProviderCalls({});
    const origFetchIssuer = (verificationService as any).fetchIndependentIssuerRecord.bind(
      verificationService,
    );
    jest
      .spyOn(verificationService as any, 'fetchIndependentIssuerRecord')
      .mockImplementationOnce(async (...args: any[]) => {
        const res = await origFetchIssuer(...args);
        return { ...res, pdfSha256: undefined };
      });

    const report = await verificationService.verifyDocument('user-1', 'doc-1');
    expect(report.status).toBe(
      DigiLockerVerificationStatus.VERIFIED_FIELDS_MATCH_DIFFERENT_PDF,
    );
    expect(report.pdfBytesMatch).toBe(false);
    expect(report.summary).toContain('independent issuer PDF hash is unavailable');
  });
});
