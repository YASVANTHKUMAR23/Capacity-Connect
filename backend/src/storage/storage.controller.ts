import { Controller, Get, Query, Res, BadRequestException } from '@nestjs/common';
import { R2StorageService } from './r2-storage.service';

@Controller('trainer/storage')
export class StorageController {
  constructor(private readonly r2Storage: R2StorageService) {}

  @Get('object')
  async getStorageObject(@Query('key') key: string, @Res() res: any) {
    if (!key || key.includes('..')) {
      throw new BadRequestException('Invalid storage key');
    }
    const signed = await this.r2Storage.getSignedDownloadUrl(key, 300);
    if (signed) {
      return res.redirect(signed);
    }
    const stream = await this.r2Storage.getObjectStream(key);
    if (!stream) {
      throw new BadRequestException('Object not found');
    }
    stream.pipe(res);
  }
}
