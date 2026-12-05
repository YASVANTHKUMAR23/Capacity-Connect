-- CreateTable
CREATE TABLE IF NOT EXISTS "intervention_notes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "trainerId" UUID NOT NULL,
  "traineeId" UUID NOT NULL,
  "courseId" UUID,
  "note" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "intervention_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "intervention_notes_trainerId_traineeId_idx" ON "intervention_notes"("trainerId", "traineeId");
CREATE INDEX IF NOT EXISTS "intervention_notes_traineeId_idx" ON "intervention_notes"("traineeId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'intervention_notes_trainerId_fkey') THEN
    ALTER TABLE "intervention_notes" ADD CONSTRAINT "intervention_notes_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'intervention_notes_traineeId_fkey') THEN
    ALTER TABLE "intervention_notes" ADD CONSTRAINT "intervention_notes_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'intervention_notes_courseId_fkey') THEN
    ALTER TABLE "intervention_notes" ADD CONSTRAINT "intervention_notes_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
