-- AlterTable
ALTER TABLE "assessment_attempts"
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
  ADD COLUMN IF NOT EXISTS "startedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "questionSnapshot" JSONB;

-- AlterTable
ALTER TABLE "assessment_answers"
  ADD COLUMN IF NOT EXISTS "selectedIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE IF NOT EXISTS "lesson_notes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "courseId" UUID NOT NULL,
  "lessonId" UUID NOT NULL,
  "content" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lesson_notes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "lesson_notes_userId_lessonId_key" ON "lesson_notes"("userId", "lessonId");
CREATE INDEX IF NOT EXISTS "lesson_notes_courseId_userId_idx" ON "lesson_notes"("courseId", "userId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lesson_notes_userId_fkey') THEN
    ALTER TABLE "lesson_notes" ADD CONSTRAINT "lesson_notes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lesson_notes_courseId_fkey') THEN
    ALTER TABLE "lesson_notes" ADD CONSTRAINT "lesson_notes_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lesson_notes_lessonId_fkey') THEN
    ALTER TABLE "lesson_notes" ADD CONSTRAINT "lesson_notes_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "course_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "lesson_discussions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "courseId" UUID NOT NULL,
  "lessonId" UUID NOT NULL,
  "content" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lesson_discussions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "lesson_discussions_lessonId_createdAt_idx" ON "lesson_discussions"("lessonId", "createdAt");
CREATE INDEX IF NOT EXISTS "lesson_discussions_courseId_idx" ON "lesson_discussions"("courseId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lesson_discussions_userId_fkey') THEN
    ALTER TABLE "lesson_discussions" ADD CONSTRAINT "lesson_discussions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lesson_discussions_courseId_fkey') THEN
    ALTER TABLE "lesson_discussions" ADD CONSTRAINT "lesson_discussions_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lesson_discussions_lessonId_fkey') THEN
    ALTER TABLE "lesson_discussions" ADD CONSTRAINT "lesson_discussions_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "course_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "announcement_reads" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "announcementId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "readAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "announcement_reads_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "announcement_reads_announcementId_userId_key" ON "announcement_reads"("announcementId", "userId");
CREATE INDEX IF NOT EXISTS "announcement_reads_userId_idx" ON "announcement_reads"("userId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'announcement_reads_announcementId_fkey') THEN
    ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'announcement_reads_userId_fkey') THEN
    ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
