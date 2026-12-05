-- Safe migration for atomic active-attempt uniqueness, autosave sequence control, and answer upserts

-- 1. Add monotonic autosave sequence tracking on assessment_attempts
ALTER TABLE "assessment_attempts"
  ADD COLUMN IF NOT EXISTS "lastAutosaveSeq" INTEGER NOT NULL DEFAULT 0;

-- Synchronize any onboarding attempts that marked gradingStatus='IN_PROGRESS' without status='IN_PROGRESS'
UPDATE "assessment_attempts"
SET "status" = 'IN_PROGRESS'
WHERE "gradingStatus" = 'IN_PROGRESS' AND "status" <> 'IN_PROGRESS';

-- Deduplicate any pre-existing multiple IN_PROGRESS attempts for the same (assessmentId, userId)
-- Keep only the most recent IN_PROGRESS attempt active and expire older stale duplicates safely
WITH ranked_active AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "assessmentId", "userId"
      ORDER BY "startedAt" DESC, "submittedAt" DESC, "id" DESC
    ) AS rn
  FROM "assessment_attempts"
  WHERE "status" = 'IN_PROGRESS'
)
UPDATE "assessment_attempts" a
SET "status" = 'EXPIRED',
    "gradingStatus" = CASE WHEN a."gradingStatus" = 'IN_PROGRESS' THEN 'GRADED' ELSE a."gradingStatus" END
FROM ranked_active r
WHERE a."id" = r."id" AND r.rn > 1;

-- Enforce one active IN_PROGRESS attempt per trainee per assessment (PostgreSQL partial unique index)
CREATE UNIQUE INDEX IF NOT EXISTS "assessment_attempts_one_active_per_user_idx"
  ON "assessment_attempts"("assessmentId", "userId")
  WHERE "status" = 'IN_PROGRESS';

-- 2. Add updatedAt and unique (attemptId, questionId) constraint on assessment_answers
ALTER TABLE "assessment_answers"
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

WITH ranked_answers AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "attemptId", "questionId"
      ORDER BY "id" DESC
    ) AS rn
  FROM "assessment_answers"
)
DELETE FROM "assessment_answers" a
USING ranked_answers r
WHERE a."id" = r."id" AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "assessment_answers_attemptId_questionId_key"
  ON "assessment_answers"("attemptId", "questionId");

-- 3. Remove fabricated sample defaults on profile_evidence for new inserts
ALTER TABLE "profile_evidence"
  ALTER COLUMN "provider" SET DEFAULT 'Not provided',
  ALTER COLUMN "year" SET DEFAULT '';
