import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Link2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlink,
  XCircle,
} from 'lucide-react';
import {
  CertificateVerificationReportItem,
  digilockerApi,
  DigiLockerDocumentItem,
  DigiLockerStatusResponse,
} from '../../services/digilockerApi';

interface DigiLockerStepPanelProps {
  latestEvidenceId?: string;
  showToast: (msg: string) => void;
  onVerificationUpdated?: () => void;
}

const VERIFICATION_BADGE: Record<string, { label: string; classes: string }> = {
  VERIFIED_EXACT_MATCH: {
    label: 'Verification completed · Exact Match',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  VERIFIED_FIELDS_MATCH_DIFFERENT_PDF: {
    label: 'Verification completed · Academic Fields Match',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  MISMATCH_DETECTED: {
    label: 'Verification failed · Academic Mismatch',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  IDENTITY_MISMATCH: {
    label: 'Verification failed · Identity Mismatch',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  CERTIFICATE_NUMBER_MISMATCH: {
    label: 'Verification failed · Certificate Number Mismatch',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  CERTIFICATE_REVOKED: {
    label: 'Certificate revoked by issuer',
    classes: 'bg-rose-100 text-rose-800 border-rose-300',
  },
  ISSUER_RECORD_MISSING: {
    label: 'Verification failed · Issuer Record Missing',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  PARSE_ERROR: {
    label: 'Verification failed · Document Parse Error',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  PROVIDER_ERROR: {
    label: 'Verification failed · Provider Unavailable',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export const DigiLockerStepPanel: React.FC<DigiLockerStepPanelProps> = ({
  latestEvidenceId,
  showToast,
  onVerificationUpdated,
}) => {
  const [statusData, setStatusData] = useState<DigiLockerStatusResponse | null>(null);
  const [documents, setDocuments] = useState<DigiLockerDocumentItem[]>([]);
  const [report, setReport] = useState<CertificateVerificationReportItem | null>(null);

  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [selectingDocId, setSelectingDocId] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  const loadDigiLockerState = useCallback(async (syncDocs = false) => {
    try {
      const status = await digilockerApi.getStatus();
      setStatusData(status);
      setReport(status.latestReport || null);

      if (status.isConnected) {
        setIsLoadingDocs(true);
        try {
          const docs = await digilockerApi.getDocuments(syncDocs);
          setDocuments(docs);
        } catch (err: any) {
          showToast(err?.message || 'Unable to load DigiLocker issued documents.');
        } finally {
          setIsLoadingDocs(false);
        }
      } else {
        setDocuments([]);
      }
    } catch {
      // Initial state fallback
    } finally {
      setIsLoadingStatus(false);
    }
  }, [showToast]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const dlState = params.get('digilocker');
    const reason = params.get('reason');
    if (dlState) {
      if (dlState === 'connected') {
        showToast('DigiLocker connected. Select an issued certificate below to verify.');
      } else if (dlState === 'denied') {
        showToast('DigiLocker consent was denied.');
      } else if (dlState === 'error') {
        showToast(reason || 'DigiLocker authorization could not be completed.');
      }
      params.delete('digilocker');
      params.delete('reason');
      const nextSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
      window.history.replaceState({}, '', cleanUrl);
    }

    void loadDigiLockerState(dlState === 'connected');
  }, [loadDigiLockerState, showToast]);

  useEffect(() => {
    const handler = () => {
      void loadDigiLockerState(false);
    };
    window.addEventListener('cc_digilocker_updated', handler);
    return () => window.removeEventListener('cc_digilocker_updated', handler);
  }, [loadDigiLockerState]);

  const handleConnect = async () => {
    if (isConnecting) return;
    setIsConnecting(true);
    try {
      const { authorizationUrl } = await digilockerApi.connect();
      window.location.href = authorizationUrl;
    } catch (err: any) {
      setIsConnecting(false);
      showToast(err?.message || 'Failed to start DigiLocker authorization.');
    }
  };

  const handleSelectDocument = async (docId: string) => {
    setSelectingDocId(docId);
    try {
      await digilockerApi.selectDocument(docId);
      await loadDigiLockerState(false);
      showToast('Certificate selected. Click "Verify Selected Certificate" to run checks.');
    } catch (err: any) {
      showToast(err?.message || 'Unable to select certificate.');
    } finally {
      setSelectingDocId(null);
    }
  };

  const handleVerifySelected = async () => {
    const selected = documents.find((d) => d.isSelected) || statusData?.selectedDocument;
    if (!selected) {
      showToast('Please select an issued certificate first.');
      return;
    }
    setIsVerifying(true);
    try {
      const newReport = await digilockerApi.verifyDocument(selected.id, latestEvidenceId);
      setReport(newReport);
      await loadDigiLockerState(false);
      onVerificationUpdated?.();
      showToast('Certificate verification completed and report saved.');
    } catch (err: any) {
      showToast(err?.message || 'Certificate verification failed.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDisconnect = async () => {
    setIsDisconnecting(true);
    try {
      await digilockerApi.disconnect();
      setDocuments([]);
      setReport(null);
      await loadDigiLockerState(false);
      showToast('DigiLocker disconnected and provider tokens revoked.');
    } catch (err: any) {
      showToast(err?.message || 'Unable to disconnect DigiLocker.');
    } finally {
      setIsDisconnecting(false);
    }
  };

  const selectedDoc = documents.find((d) => d.isSelected) || statusData?.selectedDocument;

  const getStatusLabel = () => {
    if (isConnecting) return { text: 'Connecting', cls: 'bg-blue-50 text-blue-700' };
    if (isVerifying) return { text: 'Verification processing', cls: 'bg-blue-50 text-blue-700' };
    if (isLoadingDocs) return { text: 'Documents loading', cls: 'bg-blue-50 text-blue-700' };
    const st = statusData?.status || 'NOT_CONNECTED';
    if (st === 'CONNECTED') {
      if (report?.status === 'CERTIFICATE_REVOKED') {
        return { text: 'Certificate revoked', cls: 'bg-rose-100 text-rose-800' };
      }
      if (report) {
        const isOk =
          report.status === 'VERIFIED_EXACT_MATCH' ||
          report.status === 'VERIFIED_FIELDS_MATCH_DIFFERENT_PDF';
        return {
          text: isOk ? 'Verification completed' : 'Verification failed',
          cls: isOk ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700',
        };
      }
      if (selectedDoc) {
        return { text: 'Certificate selected', cls: 'bg-indigo-50 text-indigo-700' };
      }
      return { text: 'Connected', cls: 'bg-emerald-50 text-emerald-700' };
    }
    if (st === 'CONSENT_REVOKED') return { text: 'Consent revoked', cls: 'bg-amber-50 text-amber-800' };
    if (st === 'AUTHENTICATION_REQUIRED') return { text: 'Authentication required', cls: 'bg-amber-50 text-amber-800' };
    if (st === 'CONNECTING') return { text: 'Consent pending', cls: 'bg-blue-50 text-blue-700' };
    if (st === 'ERROR') return { text: 'Connection error', cls: 'bg-rose-50 text-rose-700' };
    return { text: 'Not connected', cls: 'bg-slate-100 text-slate-700' };
  };

  const badge = getStatusLabel();

  return (
    <div className="border border-slate-200/90 rounded-xl bg-white shadow-xs overflow-hidden mb-6">
      <div className="px-4 py-3 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#1f5eff]" />
          <div>
            <p className="text-sm font-semibold text-slate-900">DigiLocker Verification (Optional / Recommended)</p>
            <p className="text-xs text-slate-500">
              Connect your Mock DigiLocker account to retrieve and verify institution-issued certificates.
            </p>
          </div>
        </div>
        <span className={`px-2.5 py-0.5 text-xs font-medium rounded-full ${badge.cls}`}>
          {badge.text}
        </span>
      </div>

      <div className="p-4 space-y-4">
        {isLoadingStatus ? (
          <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Checking DigiLocker connection status...</span>
          </div>
        ) : !statusData?.isConnected ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 space-y-1">
              {statusData?.lastError && (
                <p className="text-rose-600 font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{statusData.lastError}</span>
                </p>
              )}
              <p>
                Authorize Capacity Connect with PKCE S256 to view your institution-issued certificates (personal uploaded files are never accessed).
              </p>
            </div>
            <button
              type="button"
              disabled={isConnecting}
              onClick={() => void handleConnect()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#1f5eff] hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              {isConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{isConnecting ? 'Redirecting...' : 'Connect DigiLocker'}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Connected Account Bar */}
            <div className="flex items-center justify-between flex-wrap gap-2 bg-slate-50 rounded-lg px-3 py-2 text-xs border border-slate-200/70">
              <div>
                <span className="text-slate-500">Connected as </span>
                <strong className="text-slate-900">{statusData.providerName || statusData.providerSubject}</strong>
                {statusData.providerEmail && (
                  <span className="text-slate-500"> ({statusData.providerEmail})</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isLoadingDocs}
                  onClick={() => void loadDigiLockerState(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoadingDocs ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  disabled={isDisconnecting}
                  onClick={() => void handleDisconnect()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 font-medium cursor-pointer"
                >
                  <Unlink className="w-3 h-3" />
                  <span>Disconnect</span>
                </button>
              </div>
            </div>

            {/* Issued Documents List */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Issued Certificates in DigiLocker ({documents.length})
                </h4>
              </div>
              {isLoadingDocs ? (
                <div className="flex items-center gap-2 text-xs text-slate-500 py-3">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading issued certificates...</span>
                </div>
              ) : documents.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No institution-issued certificates found in your DigiLocker account.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg overflow-hidden">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className={`p-3 flex items-center justify-between gap-3 text-xs transition-colors ${
                        doc.isSelected ? 'bg-blue-50/50' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-900">{doc.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">
                            {doc.doctype}
                          </span>
                          {doc.providerStatus === 'REVOKED' && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold text-[10px]">
                              REVOKED
                            </span>
                          )}
                        </div>
                        <p className="text-slate-500 mt-0.5 truncate">
                          {doc.issuerName} ({doc.issuerId}) · {doc.certificateId || doc.providerUri}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={selectingDocId === doc.id}
                        onClick={() => void handleSelectDocument(doc.id)}
                        className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 cursor-pointer transition-colors ${
                          doc.isSelected
                            ? 'bg-[#1f5eff] text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {selectingDocId === doc.id
                          ? 'Selecting...'
                          : doc.isSelected
                          ? 'Selected'
                          : 'Select'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Verify Selected Certificate Action */}
            {selectedDoc && (
              <div className="flex items-center justify-between gap-3 bg-blue-50/40 border border-blue-100 rounded-lg p-3">
                <div className="text-xs">
                  <p className="font-semibold text-slate-900">
                    Selected: {selectedDoc.name}
                  </p>
                  <p className="text-slate-500">
                    URI: <code className="text-[11px]">{selectedDoc.providerUri}</code>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isVerifying}
                  onClick={() => void handleVerifySelected()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1f5eff] hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                >
                  {isVerifying ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>Verify Selected Certificate</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Verification Report Output */}
            {report && (
              <div className="border border-slate-200 rounded-lg p-3.5 space-y-3 bg-slate-50/50">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${
                      VERIFICATION_BADGE[report.status]?.classes ||
                      'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {report.status.startsWith('VERIFIED') ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : report.status === 'ISSUER_RECORD_MISSING' ? (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{VERIFICATION_BADGE[report.status]?.label || report.status}</span>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Issuer Record: <strong>{report.issuerRecordPresent ? report.issuerRecordStatus : 'MISSING'}</strong>
                  </span>
                </div>

                <p className="text-xs text-slate-700">{report.summary}</p>

                {report.digiLockerDocumentId && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        void digilockerApi
                          .openProtectedFile(`/integrations/digilocker/documents/${report.digiLockerDocumentId}/pdf`)
                          .catch((e: any) => showToast(e?.message || 'Unable to open PDF'))
                      }
                      className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>View DigiLocker PDF</span>
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() =>
                        void digilockerApi
                          .openProtectedFile(`/integrations/digilocker/documents/${report.digiLockerDocumentId}/xml`)
                          .catch((e: any) => showToast(e?.message || 'Unable to open XML'))
                      }
                      className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>View Academic XML</span>
                    </button>
                  </div>
                )}

                {report.fieldResults && report.fieldResults.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] border-collapse bg-white rounded border border-slate-200">
                      <thead>
                        <tr className="bg-slate-100 text-slate-600 text-left">
                          <th className="px-2 py-1.5">Field</th>
                          <th className="px-2 py-1.5">Uploaded</th>
                          <th className="px-2 py-1.5">DigiLocker PDF</th>
                          <th className="px-2 py-1.5">XML / Issuer</th>
                          <th className="px-2 py-1.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.fieldResults.map((f) => (
                          <tr key={f.id}>
                            <td className="px-2 py-1.5 font-medium text-slate-800">{f.fieldLabel}</td>
                            <td className="px-2 py-1.5 text-slate-600">{f.uploadedValue || '—'}</td>
                            <td className="px-2 py-1.5 text-slate-600">{f.digiLockerPdfValue || '—'}</td>
                            <td className="px-2 py-1.5 text-slate-600">
                              {f.issuerRecordValue || f.digiLockerXmlValue || '—'}
                            </td>
                            <td className="px-2 py-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded font-semibold ${
                                  f.status === 'MATCHED'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : f.status === 'MISMATCHED'
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {f.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
