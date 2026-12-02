import 'dotenv/config';
import * as crypto from 'crypto';
import { S3Client, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { R2StorageService } from './src/storage/r2-storage.service';

async function main() {
  process.env.NEON_STORAGE_BUCKET = process.env.NEON_STORAGE_BUCKET || 'uploads';
  const storage = new R2StorageService();
  const provider = storage.getProviderName();
  console.log('Resolved provider:', provider);
  if (provider !== 'NEON_OBJECT_STORAGE') {
    throw new Error(`Expected NEON_OBJECT_STORAGE, got ${provider}`);
  }

  const testContent = 'Capacity Connect live Neon Object Storage verification payload.\nTimestamp: ' + new Date().toISOString();
  const buffer = Buffer.from(testContent, 'utf8');
  const expectedSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const key = `e2e-live/test-${Date.now()}.txt`;

  // 1. Upload
  const uploadRes = await storage.uploadBuffer(key, buffer, 'text/plain');
  console.log('1. Upload result:', uploadRes);

  // 2. List bucket
  const s3 = new S3Client({
    region: process.env.AWS_REGION || 'us-east-2',
    endpoint: process.env.AWS_ENDPOINT_URL_S3,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
    forcePathStyle: true,
  });
  const listRes = await s3.send(new ListObjectsV2Command({ Bucket: 'uploads', Prefix: 'e2e-live/' }));
  const found = (listRes.Contents || []).find((o) => o.Key === key);
  if (!found) throw new Error('Uploaded object not found in bucket listing');
  console.log('2. Listed in bucket:', found.Key, 'size:', found.Size);

  // 3. Read back & verify SHA-256
  const stream = await storage.getObjectStream(key);
  if (!stream) throw new Error('Failed to read object stream back');
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const downloaded = Buffer.concat(chunks);
  const actualSha256 = crypto.createHash('sha256').update(downloaded).digest('hex');
  if (actualSha256 !== expectedSha256) {
    throw new Error(`SHA-256 mismatch: expected ${expectedSha256}, got ${actualSha256}`);
  }
  console.log('3. Read back content:\n---BEGIN---\n' + downloaded.toString('utf8') + '\n---END---');
  console.log('4. SHA-256 verified:', actualSha256);

  // 4. Signed URL
  const signedUrl = await storage.getSignedDownloadUrl(key, 60);
  if (!signedUrl) throw new Error('Failed to generate signed URL');
  console.log('5. Signed URL generated (host):', new URL(signedUrl).host);

  // 5. Delete & verify removal
  await storage.deleteObject(key);
  const listAfter = await s3.send(new ListObjectsV2Command({ Bucket: 'uploads', Prefix: key }));
  if ((listAfter.Contents || []).some((o) => o.Key === key)) {
    throw new Error('Object still exists after deleteObject');
  }
  console.log('6. Deleted and verified removal from bucket: PASS');
}

main()
  .then(() => {
    console.log('LIVE NEON OBJECT STORAGE VERIFICATION PASSED');
    process.exit(0);
  })
  .catch((err) => {
    console.error('LIVE VERIFICATION FAILED:', err);
    process.exit(1);
  });
