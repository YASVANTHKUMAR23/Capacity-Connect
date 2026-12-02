import 'dotenv/config';
import * as fs from 'fs';
import * as crypto from 'crypto';
import * as request from 'supertest';
import { Test } from '@nestjs/testing';
import { AppModule } from './src/app.module';
import { PrismaService } from './src/database/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { R2StorageService } from './src/storage/r2-storage.service';

async function main() {
  const imgPath = 'e:/Capacity Connect/image 1.1.jpg';
  if (!fs.existsSync(imgPath)) throw new Error('File not found: ' + imgPath);
  const buf = fs.readFileSync(imgPath);
  const expectedSha = crypto.createHash('sha256').update(buf).digest('hex');

  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication();
  app.setGlobalPrefix('api/v1');
  await app.init();

  const prisma = app.get(PrismaService);
  const jwt = app.get(JwtService);
  const r2 = app.get(R2StorageService);
  const trainer = await prisma.user.findFirst({ where: { role: 'TRAINER' } });
  if (!trainer) throw new Error('No trainer found');
  const token = jwt.sign({ sub: trainer.id, email: trainer.email, role: trainer.role });

  const res = await request(app.getHttpServer())
    .post('/api/v1/trainer/storage/stage')
    .set('Authorization', `Bearer ${token}`)
    .attach('file', buf, { filename: 'image 1.1.jpg', contentType: 'image/jpeg' })
    .expect(201);

  console.log('Upload response:', JSON.stringify(res.body.data));
  if (res.body.data.sha256 !== expectedSha) throw new Error('SHA-256 mismatch');

  await r2.deleteObject(res.body.data.stagingKey);
  await app.close();
  console.log('THUMBNAIL UPLOAD TEST PASSED');
}
main().catch((e) => { console.error(e); process.exit(1); });
