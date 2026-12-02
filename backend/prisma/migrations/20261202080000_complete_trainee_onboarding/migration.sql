CREATE TYPE "CertificateReviewStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

ALTER TABLE "trainee_profiles"
  ADD COLUMN "onboardingStep" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "onboardingCompletedAt" TIMESTAMPTZ(6),
  ADD COLUMN "interests" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "trainee_profiles"
SET "onboardingStep" = 4
WHERE "onboardingCompleted" = TRUE;

ALTER TABLE "trainee_profiles"
  ALTER COLUMN "stationOffice" SET DEFAULT '',
  ALTER COLUMN "designation" SET DEFAULT '';

ALTER TABLE "profile_evidence"
  ADD COLUMN "verificationStatus" "CertificateReviewStatus" NOT NULL DEFAULT 'VERIFIED';

UPDATE "profile_evidence"
SET "verificationStatus" = CASE WHEN "isVerified" THEN 'VERIFIED'::"CertificateReviewStatus" ELSE 'PENDING'::"CertificateReviewStatus" END;

ALTER TABLE "profile_evidence"
  ALTER COLUMN "verificationStatus" SET DEFAULT 'PENDING';

ALTER TABLE "assessments"
  ADD COLUMN "code" TEXT;

CREATE UNIQUE INDEX "assessments_code_key" ON "assessments"("code");
