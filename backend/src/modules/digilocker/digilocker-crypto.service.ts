import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

@Injectable()
export class DigiLockerCryptoService {
  private readonly encryptionKey: Buffer;

  constructor(private readonly configService: ConfigService) {
    const rawKey = this.configService.get<string>('digilocker.tokenEncryptionKey') || '';
    this.encryptionKey = this.deriveKey(rawKey);
  }

  private deriveKey(rawKey: string): Buffer {
    const trimmed = rawKey.trim();
    if (!trimmed) {
      throw new InternalServerErrorException(
        'DIGILOCKER_TOKEN_ENCRYPTION_KEY is not configured.',
      );
    }
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      return Buffer.from(trimmed, 'hex');
    }
    const base64Buf = Buffer.from(trimmed, 'base64');
    if (base64Buf.length === 32) {
      return base64Buf;
    }
    if (trimmed.length >= 32) {
      return crypto.createHash('sha256').update(trimmed, 'utf8').digest();
    }
    throw new InternalServerErrorException(
      'DIGILOCKER_TOKEN_ENCRYPTION_KEY must be at least 32 characters (or 64 hex chars).',
    );
  }

  encrypt(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
  }

  decrypt(ciphertext: string): string {
    const parts = ciphertext.split('.');
    if (parts.length !== 3) {
      throw new InternalServerErrorException('Invalid encrypted DigiLocker token payload.');
    }
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');

    const decipher = crypto.createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return decrypted.toString('utf8');
  }

  sha256Hex(input: Buffer | string): string {
    return crypto.createHash('sha256').update(input).digest('hex');
  }

  generateRandomToken(bytes = 32): string {
    return crypto.randomBytes(bytes).toString('base64url');
  }

  computePkceS256Challenge(verifier: string): string {
    return crypto.createHash('sha256').update(verifier, 'ascii').digest('base64url');
  }
}
