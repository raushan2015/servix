// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().startsWith('redis').default('redis://127.0.0.1:6390'),
  /** Opens the mail server's password, which the panel stores sealed (the same secret the API runs with). */
  BETTER_AUTH_SECRET: z.string().optional(),
  /** Links in emails point here: the address people open Servix at (PUBLIC_URL, else WEB_URL). */
  PUBLIC_URL: z.string().optional(),
  WEB_URL: z.string().default('http://localhost:3210'),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Invalid environment:\n' + z.prettifyError(parsed.error));
    process.exit(1);
  }
  return parsed.data;
}
