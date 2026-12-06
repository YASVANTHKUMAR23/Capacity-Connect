-- CreateEnum
CREATE TYPE "DigiLockerConnectionStatus" AS ENUM ('NOT_CONNECTED', 'CONNECTING', 'AUTHENTICATION_REQUIRED', 'CONSENT_PENDING', 'CONNECTED', 'CONSENT_REVOKED', 'DISCONNECTED', 'ERROR');

-- CreateEnum
CREATE TYPE "DigiLockerVerificationStatus" AS ENUM ('PENDING', 'PROCESSING', 'VERIFIED_EXACT_MATCH', 'VERIFIED_FIELDS_MATCH_DIFFERENT_PDF', 'MISMATCH_DETECTED', 'IDENTITY_MISMATCH', 'CERTIFICATE_NUMBER_MISMATCH', 'CERTIFICATE_REVOKED', 'ISSUER_RECORD_MISSING', 'PARSE_ERROR', 'PROVIDER_ERROR');

-- CreateEnum
CREATE TYPE "VerificationFieldStatus" AS ENUM ('MATCHED', 'MISMATCHED', 'MISSING');

-- CreateTable
CREATE TABLE "digilocker_auth_transactions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "stateHash" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "codeVerifierEncrypted" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "scopes" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "usedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "digilocker_auth_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "digilocker_connections" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" "DigiLockerConnectionStatus" NOT NULL DEFAULT 'NOT_CONNECTED',
    "providerSubject" TEXT,
    "providerName" TEXT,
    "providerEmail" TEXT,
    "grantedScopes" TEXT,
    "consentStatus" TEXT NOT NULL DEFAULT 'NONE',
    "accessTokenEncrypted" TEXT,
    "refreshTokenEncrypted" TEXT,
    "idTokenClaims" JSONB,
    "tokenExpiresAt" TIMESTAMPTZ(6),
    "lastError" TEXT,
    "connectedAt" TIMESTAMPTZ(6),
    "revokedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "digilocker_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "digilocker_documents" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "connectionId" UUID NOT NULL,
    "providerUri" TEXT NOT NULL,
    "certificateId" TEXT,
    "name" TEXT NOT NULL,
    "doctype" TEXT NOT NULL,
    "description" TEXT,
    "issuerId" TEXT NOT NULL,
    "issuerName" TEXT NOT NULL,
    "issueDate" TEXT,
    "providerStatus" TEXT,
    "mimeTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "fileSize" TEXT,
    "isSelected" BOOLEAN NOT NULL DEFAULT false,
    "pdfStorageKey" TEXT,
    "pdfSha256" TEXT,
    "xmlContent" TEXT,
    "xmlParsedData" JSONB,
    "pdfExtractedText" TEXT,
    "retrievedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "digilocker_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certificate_verification_reports" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "evidenceId" UUID,
    "digiLockerDocumentId" UUID,
    "status" "DigiLockerVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "summary" TEXT NOT NULL,
    "uploadedFileName" TEXT,
    "uploadedFileSha256" TEXT,
    "digiLockerUri" TEXT,
    "certificateNumber" TEXT,
    "issuerId" TEXT,
    "issuerName" TEXT,
    "issuerRecordPresent" BOOLEAN NOT NULL DEFAULT false,
    "issuerRecordStatus" TEXT,
    "revocationStatus" TEXT,
    "pdfBytesMatch" BOOLEAN,
    "academicFieldsMatch" BOOLEAN,
    "matchedFieldsCount" INTEGER NOT NULL DEFAULT 0,
    "mismatchedFieldsCount" INTEGER NOT NULL DEFAULT 0,
    "missingFieldsCount" INTEGER NOT NULL DEFAULT 0,
    "evidenceRefs" JSONB,
    "errorDetails" TEXT,
    "verifiedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "certificate_verification_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_field_results" (
    "id" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "fieldName" TEXT NOT NULL,
    "fieldLabel" TEXT NOT NULL,
    "uploadedValue" TEXT,
    "digiLockerPdfValue" TEXT,
    "digiLockerXmlValue" TEXT,
    "issuerRecordValue" TEXT,
    "status" "VerificationFieldStatus" NOT NULL,
    "notes" TEXT,

    CONSTRAINT "verification_field_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "digilocker_audit_events" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "digilocker_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "digilocker_auth_transactions_stateHash_key" ON "digilocker_auth_transactions"("stateHash");

-- CreateIndex
CREATE INDEX "digilocker_auth_transactions_userId_createdAt_idx" ON "digilocker_auth_transactions"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "digilocker_auth_transactions_expiresAt_idx" ON "digilocker_auth_transactions"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "digilocker_connections_userId_key" ON "digilocker_connections"("userId");

-- CreateIndex
CREATE INDEX "digilocker_connections_status_idx" ON "digilocker_connections"("status");

-- CreateIndex
CREATE INDEX "digilocker_documents_userId_isSelected_idx" ON "digilocker_documents"("userId", "isSelected");

-- CreateIndex
CREATE UNIQUE INDEX "digilocker_documents_userId_providerUri_key" ON "digilocker_documents"("userId", "providerUri");

-- CreateIndex
CREATE INDEX "certificate_verification_reports_userId_verifiedAt_idx" ON "certificate_verification_reports"("userId", "verifiedAt" DESC);

-- CreateIndex
CREATE INDEX "certificate_verification_reports_status_idx" ON "certificate_verification_reports"("status");

-- CreateIndex
CREATE INDEX "verification_field_results_reportId_idx" ON "verification_field_results"("reportId");

-- CreateIndex
CREATE INDEX "digilocker_audit_events_userId_createdAt_idx" ON "digilocker_audit_events"("userId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "digilocker_auth_transactions" ADD CONSTRAINT "digilocker_auth_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digilocker_connections" ADD CONSTRAINT "digilocker_connections_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digilocker_documents" ADD CONSTRAINT "digilocker_documents_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digilocker_documents" ADD CONSTRAINT "digilocker_documents_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "digilocker_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificate_verification_reports" ADD CONSTRAINT "certificate_verification_reports_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificate_verification_reports" ADD CONSTRAINT "certificate_verification_reports_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "profile_evidence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificate_verification_reports" ADD CONSTRAINT "certificate_verification_reports_digiLockerDocumentId_fkey" FOREIGN KEY ("digiLockerDocumentId") REFERENCES "digilocker_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_field_results" ADD CONSTRAINT "verification_field_results_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "certificate_verification_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digilocker_audit_events" ADD CONSTRAINT "digilocker_audit_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

