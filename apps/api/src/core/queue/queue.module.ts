// Author: RAUSHAN KUMAR CHAUDHARY
import { Global, Inject, Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { QUEUES, redisConnection, type JobMap } from '@servix/events';
import { Queue, QueueEvents } from 'bullmq';
import { ENV, type Env } from '../../config/env.js';

/** Enqueue background jobs (consumed by apps/worker). */
@Injectable()
export class JobQueue implements OnModuleDestroy {
  private readonly queues: Record<keyof typeof QUEUES, Queue>;
  private readonly events = new Map<string, QueueEvents>();
  private readonly connection: ReturnType<typeof redisConnection>;

  constructor(@Inject(ENV) env: Env) {
    const connection = redisConnection(env.REDIS_URL);
    this.connection = connection;
    this.queues = {
      email: new Queue(QUEUES.email, { connection }),
    };
  }

  async add<K extends keyof JobMap>(name: K, data: JobMap[K], opts?: { jobId?: string; delayMs?: number }) {
    const queue = this.queues[name.split('.')[0] as keyof typeof QUEUES];
    await queue.add(name, data, {
      jobId: opts?.jobId,
      delay: opts?.delayMs,
      attempts: 5,
      backoff: { type: 'exponential', delay: 5_000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    });
  }

  /**
   * One job, now, and its outcome: resolves when the worker has done it, rejects with what the worker threw
   * (or "timed out" when nothing answers). Tried once — for a person waiting on the result, not for delivery.
   */
  async run<K extends keyof JobMap>(name: K, data: JobMap[K], timeoutMs: number): Promise<void> {
    const key = name.split('.')[0] as keyof typeof QUEUES;
    let events = this.events.get(key);
    if (!events) {
      events = new QueueEvents(QUEUES[key], { connection: this.connection });
      this.events.set(key, events);
      await events.waitUntilReady();
    }
    const job = await this.queues[key].add(name, data, { attempts: 1, removeOnComplete: true, removeOnFail: true });
    await job.waitUntilFinished(events, timeoutMs);
  }

  async onModuleDestroy() {
    await Promise.all([...this.events.values()].map((e) => e.close()));
    await Promise.all(Object.values(this.queues).map((q) => q.close()));
  }
}

@Global()
@Module({ providers: [JobQueue], exports: [JobQueue] })
export class QueueModule {}
