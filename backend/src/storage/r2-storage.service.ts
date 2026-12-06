import { Injectable, Logger } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { Readable } from 'stream';

export const R2_FREE_TIER_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB-month free allowance

@Injectable()
export class R2StorageService {
  private readonly logger = new Logger(R2StorageService.name);
  private readonly s3: S3Client | null = null;
  private readonly bucket: string;
  private readonly isR2Configured: boolean;
  private readonly localRoot = path.join(process.cwd(), 'uploads');

  constructor() {
    const endpoint = process.env.AWS_ENDPOINT_URL_S3 || process.env.NEON_STORAGE_ENDPOINT;
    const region = process.env.AWS_REGION || process.env.NEON_STORAGE_REGION || 'us-east-2';
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID || process.env.NEON_STORAGE_ACCESS_KEY_ID;
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || process.env.NEON_STORAGE_SECRET_ACCESS_KEY;
    this.bucket = process.env.NEON_STORAGE_BUCKET || process.env.AWS_S3_BUCKET || 'uploads';

    this.isR2Configured = Boolean(endpoint && accessKeyId && secretAccessKey);
    if (this.isR2Configured) {
      this.s3 = new S3Client({
        region,
        endpoint,
        credentials: {
          accessKeyId: accessKeyId!,
          secretAccessKey: secretAccessKey!,
        },
        forcePathStyle: true, // Required for Neon Object Storage
      });
      this.logger.log(`Neon Object Storage initialized (bucket: ${this.bucket}, region: ${region})`);
    } else {
      this.logger.warn('Neon Object Storage credentials not configured; using local disk fallback under uploads/');
      if (!fs.existsSync(this.localRoot)) {
        fs.mkdirSync(this.localRoot, { recursive: true });
      }
    }
  }

  getProviderName(): 'NEON_OBJECT_STORAGE' | 'LOCAL' {
    return this.isR2Configured ? 'NEON_OBJECT_STORAGE' : 'LOCAL';
  }

  sanitizeFilename(name: string): string {
    return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
  }

  async uploadBuffer(key: string, buffer: Buffer, contentType: string): Promise<{ key: string; provider: 'NEON_OBJECT_STORAGE' | 'LOCAL' }> {
    if (!this.s3 || !this.isR2Configured) {
      throw new Error('Neon Object Storage is not configured. Set AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY.');
    }
    // Use multipart upload for files >= 5 MB
    if (buffer.length >= 5 * 1024 * 1024) {
      await this.multipartUpload(key, buffer, contentType);
    } else {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: buffer,
          ContentType: contentType,
        }),
      );
    }
    return { key, provider: 'NEON_OBJECT_STORAGE' };
  }

  private async multipartUpload(key: string, buffer: Buffer, contentType: string): Promise<void> {
    if (!this.s3) return;
    const partSize = 5 * 1024 * 1024; // 5 MB parts
    const createRes = await this.s3.send(
      new CreateMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
      }),
    );
    const uploadId = createRes.UploadId;
    if (!uploadId) throw new Error('Failed to initiate R2 multipart upload');

    const parts: { ETag: string; PartNumber: number }[] = [];
    try {
      let partNumber = 1;
      for (let offset = 0; offset < buffer.length; offset += partSize) {
        const chunk = buffer.subarray(offset, Math.min(offset + partSize, buffer.length));
        const partRes = await this.s3.send(
          new UploadPartCommand({
            Bucket: this.bucket,
            Key: key,
            UploadId: uploadId,
            PartNumber: partNumber,
            Body: chunk,
          }),
        );
        parts.push({ ETag: partRes.ETag!, PartNumber: partNumber });
        partNumber++;
      }

      await this.s3.send(
        new CompleteMultipartUploadCommand({
          Bucket: this.bucket,
          Key: key,
          UploadId: uploadId,
          MultipartUpload: { Parts: parts },
        }),
      );
    } catch (err) {
      await this.s3
        .send(
          new AbortMultipartUploadCommand({
            Bucket: this.bucket,
            Key: key,
            UploadId: uploadId,
          }),
        )
        .catch(() => {});
      throw err;
    }
  }

  async stageUpload(
    buffer: Buffer,
    originalName: string,
    contentType: string,
    trainerId: string,
  ): Promise<{ stagingKey: string; sha256: string; size: number; provider: 'NEON_OBJECT_STORAGE' | 'LOCAL' }> {
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const safeName = this.sanitizeFilename(originalName);
    const stagingKey = `staging/${trainerId}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeName}`;
    const { provider } = await this.uploadBuffer(stagingKey, buffer, contentType);
    return { stagingKey, sha256, size: buffer.length, provider };
  }

  async finalizeStagedObject(stagingKey: string, permanentKey: string): Promise<string> {
    if (this.s3 && this.isR2Configured) {
      await this.s3.send(
        new CopyObjectCommand({
          Bucket: this.bucket,
          CopySource: `${this.bucket}/${stagingKey}`,
          Key: permanentKey,
        }),
      );
      await this.deleteObject(stagingKey);
      return permanentKey;
    }

    const src = path.join(this.localRoot, stagingKey);
    const dest = path.join(this.localRoot, permanentKey);
    const destDir = path.dirname(dest);
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
    if (fs.existsSync(src)) {
      fs.renameSync(src, dest);
    }
    return permanentKey;
  }

  async getSignedDownloadUrl(key: string, expiresInSeconds = 300): Promise<string | null> {
    if (this.s3 && this.isR2Configured) {
      const cmd = new GetObjectCommand({ Bucket: this.bucket, Key: key });
      return getSignedUrl(this.s3, cmd, { expiresIn: expiresInSeconds });
    }
    return null;
  }

  async getObjectStream(key: string): Promise<Readable | null> {
    if (this.s3 && this.isR2Configured) {
      const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return res.Body as Readable;
    }
    const fullPath = path.join(this.localRoot, key);
    if (!fs.existsSync(fullPath)) return null;
    return fs.createReadStream(fullPath);
  }

  async getObjectBuffer(key: string): Promise<Buffer | null> {
    const stream = await this.getObjectStream(key);
    if (!stream) return null;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async deleteObject(key: string): Promise<void> {
    if (this.s3 && this.isR2Configured) {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key })).catch(() => {});
      return;
    }
    const fullPath = path.join(this.localRoot, key);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }
}
