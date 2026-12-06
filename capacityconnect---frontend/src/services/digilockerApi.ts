import { API_BASE_URL, authFetch, getAccessToken } from './authApi';

export type DigiLockerConnectionState =
  | 'NOT_CONNECTED'
  | 'CONNECTING'
  | 'AUTHENTICATION_REQUIRED'
  | 'CONSENT_PENDING'
  | 'CONNECTED'
  | 'CONSENT_REVOKED'
  | 'DISCONNECTED'
  | 'ERROR';

export type DigiLockerVerificationStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'VERIFIED_EXACT_MATCH'
  | 'VERIFIED_FIELDS_MATCH_DIFFERENT_PDF'
  | 'MISMATCH_DETECTED'
  | 'IDENTITY_MISMATCH'
  | 'CERTIFICATE_NUMBER_MISMATCH'
  | 'CERTIFICATE_REVOKED'
  | 'ISSUER_RECORD_MISSING'
  | 'PARSE_ERROR'
  | 'PROVIDER_ERROR';

export interface VerificationFieldResultItem {
  id: string;
  fieldName: string;
  fieldLabel: string;
  uploadedValue: string | null;
  digiLockerPdfValue: string | null;
  digiLockerXmlValue: string | null;
  issuerRecordValue: string | null;
  status: 'MATCHED' | 'MISMATCHED' | 'MISSING';
  notes: string | null;
}

export interface CertificateVerificationReportItem {
  id: string;
  userId: string;
  evidenceId: string | null;
  digiLockerDocumentId: string | null;
  status: DigiLockerVerificationStatus;
  summary: string;
  uploadedFileName: string | null;
  uploadedFileSha256: string | null;
  digiLockerUri: string | null;
  certificateNumber: string | null;
  issuerId: string | null;
  issuerName: string | null;
  issuerRecordPresent: boolean;
  issuerRecordStatus: string | null;
  revocationStatus: string | null;
  pdfBytesMatch: boolean | null;
  academicFieldsMatch: boolean | null;
  matchedFieldsCount: number;
  mismatchedFieldsCount: number;
  missingFieldsCount: number;
  evidenceRefs?: {
    uploadedEvidenceId?: string | null;
    digiLockerDocumentId?: string | null;
    uploadedFileSha256?: string | null;
    digiLockerPdfSha256?: string | null;
    issuerRecordPdfSha256?: string | null;
    uploadedVsDigiLockerPdfMatch?: boolean | null;
    uploadedVsIssuerPdfMatch?: boolean | null;
    digiLockerVsIssuerPdfMatch?: boolean | null;
  } | null;
  errorDetails: string | null;
  verifiedAt: string;
  fieldResults: VerificationFieldResultItem[];
}

export interface DigiLockerDocumentItem {
  id: string;
  providerUri: string;
  certificateId: string | null;
  name: string;
  doctype: string;
  description: string | null;
  issuerId: string;
  issuerName: string;
  issueDate: string | null;
  providerStatus: string | null;
  mimeTypes: string[];
  fileSize: string | null;
  isSelected: boolean;
  retrievedAt: string | null;
}

export interface DigiLockerStatusResponse {
  status: DigiLockerConnectionState;
  isConnected: boolean;
  consentStatus: string;
  providerName: string | null;
  providerEmail: string | null;
  providerSubject: string | null;
  grantedScopes: string | null;
  tokenExpiresAt: string | null;
  connectedAt: string | null;
  revokedAt: string | null;
  lastError: string | null;
  documentsCount: number;
  selectedDocument: DigiLockerDocumentItem | null;
  latestReport: CertificateVerificationReportItem | null;
}

export interface AdminUserVerificationSummary {
  userId: string;
  fullName: string;
  email: string;
  evidences: {
    id: string;
    fileName: string;
    provider: string;
    year: string;
    verificationStatus: string;
    createdAt: string;
  }[];
  digiLockerConnection: {
    id: string;
    status: DigiLockerConnectionState;
    providerSubject: string | null;
    providerName: string | null;
    providerEmail: string | null;
    grantedScopes: string | null;
    consentStatus: string;
    connectedAt: string | null;
    revokedAt: string | null;
    lastError: string | null;
  } | null;
  digiLockerDocuments: {
    id: string;
    providerUri: string;
    certificateId: string | null;
    name: string;
    doctype: string;
    issuerId: string;
    issuerName: string;
    issueDate: string | null;
    providerStatus: string | null;
    isSelected: boolean;
    hasPdf: boolean;
    hasXml: boolean;
    retrievedAt: string | null;
  }[];
  latestReport: CertificateVerificationReportItem | null;
  reports: CertificateVerificationReportItem[];
}

export const digilockerApi = {
  async connect(): Promise<{ authorizationUrl: string; transactionId: string }> {
    const res = await authFetch<{ authorizationUrl: string; transactionId: string }>(
      '/integrations/digilocker/connect',
      { method: 'POST', body: JSON.stringify({}) },
    );
    return res.data!;
  },

  async getStatus(): Promise<DigiLockerStatusResponse> {
    const res = await authFetch<DigiLockerStatusResponse>('/integrations/digilocker/status');
    return res.data!;
  },

  async getDocuments(refresh = true): Promise<DigiLockerDocumentItem[]> {
    const res = await authFetch<DigiLockerDocumentItem[]>(
      `/integrations/digilocker/documents?refresh=${refresh ? 'true' : 'false'}`,
    );
    return res.data || [];
  },

  async selectDocument(documentId: string): Promise<DigiLockerDocumentItem> {
    const res = await authFetch<DigiLockerDocumentItem>(
      `/integrations/digilocker/documents/${encodeURIComponent(documentId)}/select`,
      { method: 'POST' },
    );
    return res.data!;
  },

  async verifyDocument(
    documentId: string,
    evidenceId?: string,
  ): Promise<CertificateVerificationReportItem> {
    const res = await authFetch<CertificateVerificationReportItem>(
      `/integrations/digilocker/documents/${encodeURIComponent(documentId)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify(evidenceId ? { evidenceId } : {}),
      },
    );
    return res.data!;
  },

  async disconnect(): Promise<void> {
    await authFetch('/integrations/digilocker/disconnect', { method: 'POST' });
  },

  async getReport(reportId: string): Promise<CertificateVerificationReportItem> {
    const res = await authFetch<CertificateVerificationReportItem>(
      `/integrations/digilocker/verification/${encodeURIComponent(reportId)}`,
    );
    return res.data!;
  },

  async getAdminVerificationSummary(userId: string): Promise<AdminUserVerificationSummary> {
    const res = await authFetch<AdminUserVerificationSummary>(
      `/admin/users/${encodeURIComponent(userId)}/verification-summary`,
    );
    return res.data!;
  },

  async openProtectedFile(endpointPath: string): Promise<void> {
    const token = getAccessToken();
    const res = await fetch(`${API_BASE_URL}${endpointPath}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(`Unable to load document (HTTP ${res.status})`);
    }
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  },
};
