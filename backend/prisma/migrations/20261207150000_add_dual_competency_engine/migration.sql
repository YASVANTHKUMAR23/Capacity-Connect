-- Non-destructive migration for Capacity Connect Dual Competency Engine & Trainer-Trainee Matching

DO $$ BEGIN
    CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'AWAITING_ALLOCATION', 'COMPLETED', 'REASSIGNED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "LearningActivityStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "trainer_profiles"
  ADD COLUMN IF NOT EXISTS "degreeSpecialization" TEXT,
  ADD COLUMN IF NOT EXISTS "organization" TEXT NOT NULL DEFAULT 'India Meteorological Department',
  ADD COLUMN IF NOT EXISTS "subjectExpertise" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "primaryCourseName" TEXT,
  ADD COLUMN IF NOT EXISTS "primaryCourseCategoryId" UUID,
  ADD COLUMN IF NOT EXISTS "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "onboardingCompletedAt" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "maxActiveTrainees" INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS "targetActiveTrainees" INTEGER NOT NULL DEFAULT 18;

ALTER TABLE "trainee_profiles"
  ADD COLUMN IF NOT EXISTS "degreeSpecialization" TEXT,
  ADD COLUMN IF NOT EXISTS "academicBackground" TEXT,
  ADD COLUMN IF NOT EXISTS "preferredSubjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "learningGoals" TEXT,
  ADD COLUMN IF NOT EXISTS "previousLearningExp" TEXT;

ALTER TABLE "course_feedback"
  ADD COLUMN IF NOT EXISTS "trainerId" UUID,
  ADD COLUMN IF NOT EXISTS "feedbackSource" TEXT NOT NULL DEFAULT 'COURSE_ENROLLMENT';

CREATE INDEX IF NOT EXISTS "course_feedback_trainerId_idx" ON "course_feedback"("trainerId");
CREATE UNIQUE INDEX IF NOT EXISTS "course_feedback_courseId_userId_feedbackSource_key"
  ON "course_feedback"("courseId", "userId", "feedbackSource");

DO $$ BEGIN
    ALTER TABLE "course_feedback"
      ADD CONSTRAINT "course_feedback_trainerId_fkey"
      FOREIGN KEY ("trainerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "learning_material_download_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "materialId" UUID NOT NULL,
    "courseId" UUID,
    "downloadCount" INTEGER NOT NULL DEFAULT 1,
    "firstDownloadAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastDownloadAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "learning_material_download_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "learning_material_download_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "learning_material_download_events_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "learning_materials"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "learning_material_download_events_userId_materialId_key" ON "learning_material_download_events"("userId", "materialId");
CREATE INDEX IF NOT EXISTS "learning_material_download_events_userId_courseId_idx" ON "learning_material_download_events"("userId", "courseId");

CREATE TABLE IF NOT EXISTS "trainer_competency_analyses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "trainerId" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "informationScore" DOUBLE PRECISION NOT NULL,
    "suitableToTeach" BOOLEAN NOT NULL DEFAULT true,
    "supportingEvidence" JSONB,
    "missingInformation" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "calculatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trainer_competency_analyses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trainer_competency_analyses_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "trainer_competency_analyses_trainerId_subject_key" ON "trainer_competency_analyses"("trainerId", "subject");
CREATE INDEX IF NOT EXISTS "trainer_competency_analyses_subject_idx" ON "trainer_competency_analyses"("subject");

CREATE TABLE IF NOT EXISTS "trainer_feedback_analyses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "trainerId" UUID NOT NULL,
    "subject" TEXT NOT NULL DEFAULT 'ALL',
    "feedbackScore" DOUBLE PRECISION,
    "feedbackCount" INTEGER NOT NULL DEFAULT 0,
    "dataSufficiency" TEXT NOT NULL DEFAULT 'INSUFFICIENT_DATA',
    "sentimentBreakdown" JSONB,
    "aspectScores" JSONB,
    "teachingClarityLevel" TEXT,
    "subjectExplanationLevel" TEXT,
    "practicalExplanationLevel" TEXT,
    "doubtClarificationLevel" TEXT,
    "calculatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trainer_feedback_analyses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trainer_feedback_analyses_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "trainer_feedback_analyses_trainerId_subject_key" ON "trainer_feedback_analyses"("trainerId", "subject");
CREATE INDEX IF NOT EXISTS "trainer_feedback_analyses_trainerId_idx" ON "trainer_feedback_analyses"("trainerId");

CREATE TABLE IF NOT EXISTS "trainee_competency_analyses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "traineeId" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "competencyScore" DOUBLE PRECISION,
    "targetScore" DOUBLE PRECISION NOT NULL DEFAULT 80,
    "proficiencyStatus" TEXT NOT NULL DEFAULT 'INSUFFICIENT_DATA',
    "knowledgeLevel" TEXT NOT NULL DEFAULT 'Beginner',
    "strengths" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "competencyGaps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "learningProgress" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "evidenceUsed" JSONB,
    "dataSufficiency" TEXT NOT NULL DEFAULT 'INSUFFICIENT_DATA',
    "calculatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trainee_competency_analyses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trainee_competency_analyses_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "trainee_competency_analyses_traineeId_subject_key" ON "trainee_competency_analyses"("traineeId", "subject");
CREATE INDEX IF NOT EXISTS "trainee_competency_analyses_subject_idx" ON "trainee_competency_analyses"("subject");

CREATE TABLE IF NOT EXISTS "trainer_trainee_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "trainerId" UUID,
    "traineeId" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "trainerInformationScore" DOUBLE PRECISION,
    "trainerFeedbackScore" DOUBLE PRECISION,
    "trainerSuitabilityScore" DOUBLE PRECISION,
    "traineeCompetencyScore" DOUBLE PRECISION,
    "compatibilityScore" DOUBLE PRECISION,
    "matchingExplanation" TEXT NOT NULL,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reassignedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trainer_trainee_assignments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trainer_trainee_assignments_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "trainer_trainee_assignments_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "trainer_trainee_assignments_trainerId_status_idx" ON "trainer_trainee_assignments"("trainerId", "status");
CREATE INDEX IF NOT EXISTS "trainer_trainee_assignments_traineeId_subject_status_idx" ON "trainer_trainee_assignments"("traineeId", "subject", "status");

CREATE TABLE IF NOT EXISTS "learning_activity_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "trainerId" UUID NOT NULL,
    "traineeId" UUID NOT NULL,
    "courseId" UUID,
    "materialId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "dueDate" TIMESTAMPTZ(6),
    "status" "LearningActivityStatus" NOT NULL DEFAULT 'PENDING',
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "learning_activity_assignments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "learning_activity_assignments_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "learning_activity_assignments_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "learning_activity_assignments_trainerId_status_idx" ON "learning_activity_assignments"("trainerId", "status");
CREATE INDEX IF NOT EXISTS "learning_activity_assignments_traineeId_status_idx" ON "learning_activity_assignments"("traineeId", "status");
