// Author: RAUSHAN KUMAR CHAUDHARY
import { createPrismaClient, pruneRecords } from '@servix/database';
import { QUEUES, redisConnection, type JobMap } from '@servix/events';
import { Queue, Worker, type Job } from 'bullmq';
import pino from 'pino';
import { loadEnv } from './env.js';
import { startHeartbeat } from './heartbeat.js';
import { sendEmail } from './jobs/send-email.js';

const env = loadEnv();
const log = pino({
  level: env.LOG_LEVEL,
  base: { service: 'worker' },
  transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
});
const prisma = createPrismaClient(env.DATABASE_URL);
const connection = redisConnection(env.REDIS_URL);

type Handler = (job: Job) => Promise<void>;
const handlers: { [K in keyof JobMap]: Handler } = {
  'email.send': (job) => sendEmail(prisma, env, job.data as JobMap['email.send'], log),
};

const workers = Object.values(QUEUES).map(
  (queue) =>
    new Worker(
      queue,
      async (job) => {
        const handler = handlers[job.name as keyof JobMap];
        if (!handler) throw new Error(`No handler for job ${job.name}`);
        await handler(job);
      },
      { connection, concurrency: env.WORKER_CONCURRENCY },
    ),
);

// Schedules of earlier versions (figures of the AI office, the weekly digest of tasks) are taken off the queue they were put on.
const retired = new Queue('metrics', { connection });
for (const id of ['metrics-hourly', 'agent-hours-hourly', 'weekly-digest']) await retired.removeJobScheduler(id).catch(() => undefined);
await retired.close();

// The worker's own housekeeping (nobody else asks for it): records older than their limit are removed
// (RETENTION_DAYS of @servix/database). Once a day, and soon after the start, so a server that is switched off
// at night still gets its turn.
const RECORDS = 'records';
const records = new Queue(RECORDS, { connection });
await records.upsertJobScheduler('records-prune', { every: 24 * 3600_000 }, { name: 'records.prune', opts: { removeOnComplete: 10, removeOnFail: 10 } });
await records.add('records.prune', {}, { delay: 60_000, jobId: 'records-prune-start', removeOnComplete: true, removeOnFail: true });
await records.close();
workers.push(new Worker(RECORDS, async () => log.info({ removed: await pruneRecords(prisma) }, 'old records removed'), { connection }));

for (const w of workers) {
  w.on('failed', (job, err) => log.error({ queue: w.name, job: job?.name, id: job?.id, attempts: job?.attemptsMade, err: err.message }, 'job failed'));
  w.on('completed', (job) => log.debug({ queue: w.name, job: job.name, id: job.id }, 'job completed'));
}

const stopHeartbeat = startHeartbeat(env.REDIS_URL);

log.info({ queues: Object.values(QUEUES), concurrency: env.WORKER_CONCURRENCY }, 'worker started');

async function shutdown(signal: string) {
  log.info({ signal }, 'shutting down');
  stopHeartbeat();
  await Promise.all(workers.map((w) => w.close()));
  await prisma.$disconnect();
  process.exit(0);
}
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));
