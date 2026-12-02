-- CreateEnum
CREATE TYPE "AssessmentStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'LIVE', 'COMPLETED', 'ARCHIVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AssessmentType" ADD VALUE 'ASSIGNMENT';
ALTER TYPE "AssessmentType" ADD VALUE 'PRACTICE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "QuestionType" ADD VALUE 'SHORT_ANSWER';
ALTER TYPE "QuestionType" ADD VALUE 'DESCRIPTIVE';

-- AlterTable
ALTER TABLE "assessment_answers" ADD COLUMN     "feedback" TEXT,
ADD COLUMN     "marksAwarded" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
ADD COLUMN     "textAnswer" TEXT;

-- AlterTable
ALTER TABLE "assessment_attempts" ADD COLUMN     "gradingStatus" TEXT NOT NULL DEFAULT 'GRADED',
ADD COLUMN     "maxScore" DOUBLE PRECISION NOT NULL DEFAULT 100.0,
ADD COLUMN     "percentage" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
ADD COLUMN     "tabSwitchCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "assessment_questions" ADD COLUMN     "correctAnswerText" TEXT,
ADD COLUMN     "isReusable" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "topic" TEXT;

-- AlterTable
ALTER TABLE "assessments" ADD COLUMN     "deadline" TIMESTAMPTZ(6),
ADD COLUMN     "detectTabSwitching" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "instructions" TEXT,
ADD COLUMN     "publishedAt" TIMESTAMPTZ(6),
ADD COLUMN     "scheduledAt" TIMESTAMPTZ(6),
ADD COLUMN     "showAnswersAfterDeadline" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shuffleQuestions" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "status" "AssessmentStatus" NOT NULL DEFAULT 'DRAFT';

-- CreateIndex
CREATE INDEX "assessments_authorId_idx" ON "assessments"("authorId");

-- CreateIndex
CREATE INDEX "assessments_status_idx" ON "assessments"("status");
