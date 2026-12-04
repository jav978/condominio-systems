import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

const QUEUE_PREFIX = 'condo:bull';

let sharedConnection: Redis | null = null;
const queues = new Map<string, Queue>();

function getConnection(): Redis {
  if (!sharedConnection) {
    const url = process.env.REDIS_URL ?? 'redis://localhost:6379/3';
    sharedConnection = new Redis(url, { maxRetriesPerRequest: null });
  }
  return sharedConnection;
}

export function getQueue(name: 'mail-poll' | 'document-parse' | 'report-generate' | 'mail-send'): Queue {
  let q = queues.get(name);
  if (!q) {
    q = new Queue(name, {
      connection: getConnection(),
      prefix: QUEUE_PREFIX,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    });
    queues.set(name, q);
  }
  return q;
}
