import path from 'node:path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(import.meta.dirname, '../../../.env') });
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import knex from 'knex';
import pino from 'pino';
import { processDocumentParse } from './processors/document-parse.processor.js';
import { processMailPoll } from './processors/mail-poll.processor.js';
import { processMailSend } from './processors/mail-send.processor.js';
import { processReportGenerate } from './processors/report-generate.processor.js';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379/3';

const db = knex({
  client: 'pg',
  connection:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/condominio_systems',
  pool: { min: 1, max: 5 },
});

const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
connection.on('error', (err) => {
  logger.error({ err }, 'Error de conexión Redis en Worker');
});
const QUEUE_PREFIX = 'condo:bull';

export const QUEUES = {
  MAIL_POLL: 'mail-poll',
  DOCUMENT_PARSE: 'document-parse',
  REPORT_GENERATE: 'report-generate',
  MAIL_SEND: 'mail-send',
} as const;

const parseQueue = new Queue(QUEUES.DOCUMENT_PARSE, {
  connection,
  prefix: QUEUE_PREFIX,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 3000 },
  },
});

const mailPollWorker = new Worker(
  QUEUES.MAIL_POLL,
  async (job) => {
    await processMailPoll(db, parseQueue, logger, job.data.mailAccountId);
  },
  { connection, prefix: QUEUE_PREFIX },
);

const documentParseWorker = new Worker(
  QUEUES.DOCUMENT_PARSE,
  async (job) => {
    await processDocumentParse(db, logger, job.data);
  },
  { connection, prefix: QUEUE_PREFIX },
);

const reportWorker = new Worker(
  QUEUES.REPORT_GENERATE,
  async (job) => {
    await processReportGenerate(db, logger, job.data);
  },
  { connection, prefix: QUEUE_PREFIX },
);

const mailSendWorker = new Worker(
  QUEUES.MAIL_SEND,
  async (job) => {
    await processMailSend(db, logger, job.data);
  },
  {
    connection,
    prefix: QUEUE_PREFIX,
    limiter: { max: 5, duration: 1000 },
  },
);

for (const w of [mailPollWorker, documentParseWorker, reportWorker, mailSendWorker]) {
  w.on('failed', (job, err) => {
    logger.error({ queue: w.name, jobId: job?.id, err }, 'Error en job de BullMQ');
  });
  w.on('error', (err) => {
    logger.error({ queue: w.name, err }, 'Error interno en worker BullMQ');
  });
}

logger.info({ queues: Object.values(QUEUES), redisUrl }, 'CondominioSystems Worker iniciado');

async function shutdown() {
  logger.info('Cerrando CondominioSystems Worker...');
  await Promise.all([
    mailPollWorker.close(),
    documentParseWorker.close(),
    reportWorker.close(),
    mailSendWorker.close(),
    parseQueue.close(),
  ]);
  await db.destroy();
  await connection.quit();
  process.exit(0);
}

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Promesa rechazada no manejada (unhandledRejection) en Worker');
});

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'Excepción no capturada (uncaughtException) en Worker');
});

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
