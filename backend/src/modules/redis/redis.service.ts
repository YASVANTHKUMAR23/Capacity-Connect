import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createClient, RedisClientType } from 'redis';
import * as crypto from 'crypto';

const LUA_CAS_SET = `
local genKey = KEYS[1]
local dataKey = KEYS[2]
local expectedGen = ARGV[1]
local ttl = tonumber(ARGV[2])
local payload = ARGV[3]

local currentGen = redis.call('GET', genKey)
if not currentGen then
  currentGen = '1'
  redis.call('SET', genKey, currentGen)
end

if currentGen == expectedGen then
  redis.call('SETEX', dataKey, ttl, payload)
  return 1
end
return 0
`;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: RedisClientType | null = null;
  private ready = false;

  async onModuleInit(): Promise<void> {
    const url = process.env.REDIS_URL;
    if (!url) {
      this.logger.warn('REDIS_URL not configured; Redis caching disabled (using PostgreSQL directly).');
      return;
    }

    try {
      this.client = createClient({
        url,
        socket: {
          reconnectStrategy: (retries) => Math.min(retries * 500, 5000),
        },
      });

      this.client.on('ready', () => {
        this.ready = true;
        this.logger.log('Connected to Redis Open Source');
      });

      this.client.on('end', () => {
        this.ready = false;
      });

      this.client.on('error', (err) => {
        this.ready = false;
        this.logger.warn(`Redis error (falling back to PostgreSQL): ${err?.message || err}`);
      });

      await this.client.connect();
      const pong = await this.client.ping();
      this.ready = pong === 'PONG';
    } catch (err: any) {
      this.ready = false;
      this.logger.warn(`Redis unavailable at startup (falling back to PostgreSQL): ${err?.message || err}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => {});
      this.ready = false;
    }
  }

  isReady(): boolean {
    return this.ready && Boolean(this.client?.isOpen);
  }

  async ping(): Promise<boolean> {
    if (!this.isReady() || !this.client) return false;
    try {
      return (await this.client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  hashQuery(params: Record<string, unknown>): string {
    const normalized = Object.keys(params)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
          acc[k] = params[k];
        }
        return acc;
      }, {});
    return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex').slice(0, 16);
  }

  serialize(value: unknown): string {
    return JSON.stringify(value, (_key, val) => {
      if (typeof val === 'bigint') return val.toString();
      if (val && typeof val === 'object' && typeof (val as any).toNumber === 'function') {
        return (val as any).toNumber();
      }
      return val;
    });
  }

  deserialize<T>(raw: string): T {
    return JSON.parse(raw) as T;
  }

  async getGeneration(genKey: string): Promise<string> {
    if (!this.isReady() || !this.client) return '1';
    try {
      let val = await this.client.get(genKey);
      if (!val) {
        await this.client.setNX(genKey, '1');
        val = (await this.client.get(genKey)) || '1';
      }
      return String(val);
    } catch {
      return '1';
    }
  }

  async incrGeneration(...genKeys: string[]): Promise<void> {
    if (!this.isReady() || !this.client || !genKeys.length) return;
    try {
      await Promise.all(genKeys.map((k) => this.client!.incr(k)));
    } catch (err: any) {
      this.logger.warn(`Redis INCR failed for [${genKeys.join(', ')}]: ${err?.message}`);
    }
  }

  async getOrSetWithGen<T>(
    genKey: string,
    buildKey: (gen: string) => string,
    ttlSeconds: number,
    fetcher: () => Promise<T>,
  ): Promise<T> {
    if (!this.isReady() || !this.client) {
      return fetcher();
    }

    let expectedGen = '1';
    let dataKey = '';
    try {
      expectedGen = await this.getGeneration(genKey);
      dataKey = buildKey(expectedGen);
      const cached = await this.client.get(dataKey);
      if (cached !== null) {
        return this.deserialize<T>(String(cached));
      }
    } catch (err: any) {
      this.logger.warn(`Redis read failed (${dataKey}): ${err?.message}`);
      return fetcher();
    }

    const fresh = await fetcher();

    try {
      if (this.isReady() && this.client) {
        const payload = this.serialize(fresh);
        await this.client.eval(LUA_CAS_SET, {
          keys: [genKey, dataKey],
          arguments: [expectedGen, String(ttlSeconds), payload],
        });
      }
    } catch (err: any) {
      this.logger.warn(`Redis Lua CAS write failed (${dataKey}): ${err?.message}`);
    }

    return fresh;
  }

  async cleanupByPrefix(prefix: string): Promise<number> {
    if (!this.isReady() || !this.client) return 0;
    let cursor = '0';
    let deleted = 0;
    try {
      do {
        const res = await this.client.scan(cursor, { MATCH: `${prefix}*`, COUNT: 100 });
        cursor = res.cursor;
        if (res.keys.length > 0) {
          await this.client.unlink(res.keys);
          deleted += res.keys.length;
        }
      } while (cursor !== '0');
    } catch (err: any) {
      this.logger.warn(`Redis SCAN/UNLINK failed (${prefix}): ${err?.message}`);
    }
    return deleted;
  }
}
