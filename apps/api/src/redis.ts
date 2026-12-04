import { Redis } from 'ioredis';

export function createRedis(): Redis {
  const url = process.env.REDIS_URL ?? 'redis://localhost:6379/3';
  const keyPrefix = process.env.REDIS_KEY_PREFIX ?? 'condo:';

  return new Redis(url, {
    keyPrefix,
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });
}
