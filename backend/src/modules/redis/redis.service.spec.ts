import { RedisService } from './redis.service';

describe('RedisService', () => {
  let service: RedisService;

  beforeEach(() => {
    service = new RedisService();
  });

  it('produces deterministic query hashes regardless of key order', () => {
    const h1 = service.hashQuery({ page: 1, limit: 10, search: 'cyclone' });
    const h2 = service.hashQuery({ search: 'cyclone', limit: 10, page: 1 });
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(16);
  });

  it('serializes BigInt and Decimal-like values safely', () => {
    const decimalLike = { toNumber: () => 87.5 };
    const raw = service.serialize({ count: BigInt(42), score: decimalLike, name: 'IMD' });
    const parsed = service.deserialize<{ count: string; score: number; name: string }>(raw);
    expect(parsed).toEqual({ count: '42', score: 87.5, name: 'IMD' });
  });

  it('falls back to PostgreSQL fetcher when Redis is not connected', async () => {
    const fetcher = jest.fn().mockResolvedValue({ ok: true });
    const result = await service.getOrSetWithGen(
      'cc:v1:gen:test',
      (g) => `cc:v1:test:g${g}`,
      60,
      fetcher,
    );
    expect(result).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await service.ping()).toBe(false);
  });

  it('handles incrGeneration and cleanupByPrefix gracefully when disconnected', async () => {
    await expect(service.incrGeneration('cc:v1:gen:admin')).resolves.toBeUndefined();
    await expect(service.cleanupByPrefix('cc:v1:admin:')).resolves.toBe(0);
  });
});
