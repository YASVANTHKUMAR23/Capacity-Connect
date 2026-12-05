
import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';

import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit(): Promise<void> {
    const maxRetries = 5;
    const retryDelayMs = 2500;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        if (attempt > 1) {
          this.logger.log(`Attempting connection to PostgreSQL (attempt ${attempt}/${maxRetries})...`);
        }
        await this.$connect();
        this.logger.log('Connected to PostgreSQL via Prisma');
        this.registerReconnectMiddleware();
        return;
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `Connection attempt ${attempt}/${maxRetries} failed: ${errorMsg}`,
        );

        if (attempt === maxRetries) {
          this.logger.error(
            'Exhausted all retries to connect to PostgreSQL',
            error instanceof Error ? error.stack : String(error),
          );
          throw error;
        }

        // Wait before retrying to allow Neon compute instance to resume from auto-suspend
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }

  private registerReconnectMiddleware(): void {
    const client = this as any;
    if (typeof client.$use !== 'function') return;
    client.$use(async (params: any, next: (params: any) => Promise<any>) => {
      try {
        return await next(params);
      } catch (error: any) {
        const code = error?.code;
        if (code === 'P1017' || code === 'P1001') {
          this.logger.warn(
            `Transient DB connection error (${code}), reconnecting and retrying query...`,
          );
          await this.$disconnect().catch(() => {});
          await new Promise((resolve) => setTimeout(resolve, 500));
          await this.$connect();
          return await next(params);
        }
        throw error;
      }
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();

    this.logger.log('Disconnected from PostgreSQL');
  }
}
