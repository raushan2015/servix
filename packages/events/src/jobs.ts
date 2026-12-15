// Author: RAUSHAN KUMAR CHAUDHARY
/** BullMQ queues and job payloads shared by producers (api) and consumers (worker). */
export const QUEUES = {
  email: 'email',
} as const;

export interface EmailJob {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Who an answer goes to, when that is not the sender (feedback: the person who wrote it). */
  replyTo?: string;
  /** Files to attach: the rows of email_attachment with this `batch`. They are too big to travel in the job itself. */
  attachmentBatch?: string;
  /** Read the mail server's settings now instead of the copy of the last seconds (the test email after a change). */
  fresh?: boolean;
}

export interface JobMap {
  'email.send': EmailJob;
}

/** Parse a redis:// URL into BullMQ/ioredis connection options. */
export function redisConnection(url: string) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username || undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0,
    maxRetriesPerRequest: null,
  };
}
