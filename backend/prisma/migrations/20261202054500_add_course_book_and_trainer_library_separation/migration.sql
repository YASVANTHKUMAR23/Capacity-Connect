-- CreateEnum
CREATE TYPE "MaterialCollection" AS ENUM ('COURSE_BOOK', 'TRAINER_LIBRARY');

-- AlterTable
ALTER TABLE "learning_materials"
ADD COLUMN "collection" "MaterialCollection" NOT NULL DEFAULT 'TRAINER_LIBRARY',
ADD COLUMN "moduleId" UUID,
ADD COLUMN "uploaderId" UUID,
ADD COLUMN "description" TEXT,
ADD COLUMN "chapterTitle" TEXT,
ADD COLUMN "topicTitle" TEXT,
ADD COLUMN "fileName" TEXT,
ADD COLUMN "mimeType" TEXT,
ADD COLUMN "fileHash" TEXT,
ADD COLUMN "version" TEXT NOT NULL DEFAULT 'v1.0',
ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "viewsCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "learning_materials" ALTER COLUMN "category" SET DEFAULT 'Documents';

-- CreateIndex
CREATE INDEX "learning_materials_courseId_collection_idx" ON "learning_materials"("courseId", "collection");
CREATE INDEX "learning_materials_collection_idx" ON "learning_materials"("collection");
CREATE UNIQUE INDEX "learning_materials_courseId_collection_fileHash_key" ON "learning_materials"("courseId", "collection", "fileHash");

-- AddForeignKey
ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "course_modules"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
