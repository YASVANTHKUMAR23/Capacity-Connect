-- AlterTable
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "language" TEXT NOT NULL DEFAULT 'English',
ADD COLUMN IF NOT EXISTS "learningObjectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN IF NOT EXISTS "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "learning_materials" ADD COLUMN IF NOT EXISTS "lessonId" UUID;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "learning_materials_lessonId_idx" ON "learning_materials"("lessonId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'learning_materials_lessonId_fkey'
  ) THEN
    ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "course_lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
