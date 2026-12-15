// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  API_PORT: z.coerce.number().int().default(3221),
  /** 127.0.0.1 on the host; 0.0.0.0 inside a container (only the web app should reach it). */
  API_HOST: z.string().default('127.0.0.1'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().startsWith('redis').default('redis://127.0.0.1:6390'),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().default('http://localhost:3210'),
  WEB_URL: z.url().default('http://localhost:3210'),
  /** Extra browser origins allowed to call auth endpoints (comma separated). */
  TRUSTED_ORIGINS: z.string().default(''),
  /** The web panel's port on this server (native installs). Set, the server's current addresses on it may sign in. */
  WEB_PORT: z.coerce.number().int().positive().optional(),
  API_RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(600),
  /** My Server: apps/host-agent's Unix socket and shared token (unset = feature shows "agent not installed"). */
  HOST_AGENT_SOCKET: z.string().default('/run/servix/host-agent.sock'),
  HOST_AGENT_TOKEN: z.string().default(''),
  /** Slug of the one organization that owns this server; synced to organization.hostOwner at start. */
  HOST_OWNER_ORG: z.string().default(''),
  /** Address people open Servix at, for links in emails (defaults to WEB_URL). */
  PUBLIC_URL: z.string().default(''),
  /** TECHSHAN account portal URL for panel linking and mobile sync. */
  TECHSHAN_URL: z.string().default('https://techshan.app'),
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

export const ENV = Symbol('ENV');
