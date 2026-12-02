import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { AppModule } from './src/app.module';
import { PrismaService } from './src/database/prisma.service';

async function run() {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app: INestApplication = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  await app.init();

  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();

  // Find a trainer and a trainee from DB
  const trainer = await prisma.user.findFirst({ where: { role: 'TRAINER' } });
  const trainee = await prisma.user.findFirst({ where: { role: 'TRAINEE' } });
  if (!trainer || !trainee) {
    throw new Error('Missing trainer or trainee user in DB for E2E test');
  }

  // Sign in or generate JWT using AuthService? Let's use JwtService directly
  const { JwtService } = await import('@nestjs/jwt');
  const jwtService = app.get(JwtService);
  const trainerToken = jwtService.sign({ sub: trainer.id, email: trainer.email, role: trainer.role });
  const traineeToken = jwtService.sign({ sub: trainee.id, email: trainee.email, role: trainee.role });

  let createdCourseId: string | null = null;
  let uploadedMaterialId: string | null = null;
  let uploadedFilePath: string | null = null;

  try {
    // Test A: Create empty new course (0 modules, 0 lessons)
    const createRes = await request(server)
      .post('/api/trainer/courses')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        code: `E2E-${Date.now()}`,
        title: 'E2E Test Empty Course',
        category: 'Meteorology',
        level: 'Intermediate',
        description: 'E2E verification course',
        status: 'Draft',
      })
      .expect(201);

    createdCourseId = createRes.body.id || createRes.body.data?.id || createRes.body.course?.id;
    if (!createdCourseId) throw new Error('Test A failed: no course ID returned: ' + JSON.stringify(createRes.body));
    const modCount = await prisma.courseModule.count({ where: { courseId: createdCourseId } });
    if (modCount !== 0) throw new Error(`Test A failed: expected 0 modules, got ${modCount}`);
    console.log('Test A (Empty new course, 0 modules/lessons): PASS');

    // Test B: Add empty module (0 auto-created placeholder lessons)
    const modRes = await request(server)
      .post(`/api/trainer/courses/${createdCourseId}/modules`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ title: 'E2E Module 1' })
      .expect(201);

    const moduleId = modRes.body.id || modRes.body.data?.id;
    if (!moduleId) throw new Error('Test B failed: no moduleId returned: ' + JSON.stringify(modRes.body));
    const lessonCountAfterMod = await prisma.courseLesson.count({ where: { moduleId } });
    if (lessonCountAfterMod !== 0) {
      throw new Error(`Test B failed: expected 0 lessons in new empty module, got ${lessonCountAfterMod}`);
    }
    console.log('Test B (Empty module, 0 placeholder lessons): PASS');

    // Test C: Add lesson to module
    const lessonRes = await request(server)
      .post(`/api/trainer/modules/${moduleId}/lessons`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ title: 'E2E Lesson 1', type: 'text', duration: '20 mins', contentBody: 'Initial content' })
      .expect(201);

    const lessonId = lessonRes.body.id || lessonRes.body.data?.id;
    if (!lessonId) throw new Error('Test C failed: no lesson ID returned');
    console.log('Test C (Add lesson to module): PASS');

    // Test D & E: Upload real PDF binary to COURSE_BOOK & verify disk + SHA-256 + DB + GET
    const pdfBuffer = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
    const expectedHash = crypto.createHash('sha256').update(pdfBuffer).digest('hex');

    const uploadRes = await request(server)
      .post('/api/trainer/library/upload')
      .set('Authorization', `Bearer ${trainerToken}`)
      .field('title', 'E2E Course Book PDF')
      .field('collection', 'COURSE_BOOK')
      .field('courseId', createdCourseId)
      .field('moduleId', moduleId)
      .field('topicTitle', 'E2E Lesson 1')
      .field('format', 'PDF Document')
      .field('category', 'Course Book')
      .attach('file', pdfBuffer, { filename: 'e2e-coursebook.pdf', contentType: 'application/pdf' })
      .expect(201);

    uploadedMaterialId = uploadRes.body.id || uploadRes.body.data?.id;
    const dbMat = await prisma.learningMaterial.findUnique({ where: { id: uploadedMaterialId! } });
    if (!dbMat || dbMat.fileHash !== expectedHash || dbMat.collection !== 'COURSE_BOOK') {
      throw new Error('Test D/E failed: DB record mismatch');
    }
    const diskPath = path.join(process.cwd(), 'uploads', 'materials', path.basename(dbMat.fileUrl));
    uploadedFilePath = diskPath;
    if (!fs.existsSync(diskPath)) {
      throw new Error(`Test E failed: physical file missing on disk at ${diskPath}`);
    }

    const listRes = await request(server)
      .get(`/api/trainer/library?collection=COURSE_BOOK&courseId=${createdCourseId}`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .expect(200);
    const found = JSON.stringify(listRes.body).includes(uploadedMaterialId!);
    if (!found) throw new Error('Test E failed: uploaded file not visible in GET /trainer/library');
    console.log('Test D & E (Real PDF upload, disk file, SHA-256, DB, Course Book visibility): PASS');

    // Test F: Duplicate detection (409 Conflict)
    await request(server)
      .post('/api/trainer/library/upload')
      .set('Authorization', `Bearer ${trainerToken}`)
      .field('title', 'E2E Course Book PDF Duplicate')
      .field('collection', 'COURSE_BOOK')
      .field('courseId', createdCourseId)
      .field('format', 'PDF Document')
      .attach('file', pdfBuffer, { filename: 'e2e-coursebook-dup.pdf', contentType: 'application/pdf' })
      .expect(409);
    console.log('Test F (SHA-256 duplicate detection 409): PASS');

    // Test G: Safe course/lesson editing preserves lesson ID & material association
    await request(server)
      .patch(`/api/trainer/courses/${createdCourseId}`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        title: 'E2E Test Empty Course Updated',
        modules: [
          {
            id: moduleId,
            title: 'E2E Module 1 Updated',
            lessons: [
              {
                id: lessonId,
                title: 'E2E Lesson 1 Updated',
                type: 'text',
                duration: '25 mins',
                contentBody: 'Updated content',
              },
            ],
          },
        ],
      })
      .expect(200);

    const preservedLesson = await prisma.courseLesson.findUnique({ where: { id: lessonId } });
    if (!preservedLesson || preservedLesson.title !== 'E2E Lesson 1 Updated') {
      throw new Error('Test G failed: lesson ID was not preserved during updateCourse');
    }
    const preservedMat = await prisma.learningMaterial.findUnique({ where: { id: uploadedMaterialId! } });
    if (!preservedMat || preservedMat.moduleId !== moduleId) {
      throw new Error('Test G failed: Course Book material association lost');
    }
    console.log('Test G (Safe course/lesson editing preserves IDs & file links): PASS');

    // Test H: RBAC (403 for trainee on trainer endpoints)
    await request(server)
      .post('/api/trainer/courses')
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({ title: 'Unauthorized Course' })
      .expect(403);
    console.log('Test H (RBAC 403 for trainee): PASS');
  } finally {
    // Cleanup
    if (uploadedMaterialId) {
      await prisma.learningMaterial.deleteMany({ where: { id: uploadedMaterialId } }).catch(() => {});
    }
    if (uploadedFilePath && fs.existsSync(uploadedFilePath)) {
      fs.unlinkSync(uploadedFilePath);
    }
    if (createdCourseId) {
      await prisma.courseLesson.deleteMany({ where: { module: { courseId: createdCourseId } } }).catch(() => {});
      await prisma.courseModule.deleteMany({ where: { courseId: createdCourseId } }).catch(() => {});
      await prisma.course.deleteMany({ where: { id: createdCourseId } }).catch(() => {});
    }
    await app.close();
  }
}

run()
  .then(() => {
    console.log('ALL E2E TESTS PASSED');
    process.exit(0);
  })
  .catch((err) => {
    console.error('E2E TEST FAILED:', err);
    process.exit(1);
  });
