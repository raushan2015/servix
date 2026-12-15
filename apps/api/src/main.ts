// Author: RAUSHAN KUMAR CHAUDHARY
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { sessionTokenForApps, type Auth } from '@servix/auth';
import { toNodeHandler } from 'better-auth/node';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { ENV, type Env } from './config/env.js';
import { AUTH } from './core/auth/auth.constants.js';
import { contextMiddleware } from './core/context/context.middleware.js';
import { setupApiDocs } from './core/http/api-docs.js';
import { LocalLatencyMonitor } from './modules/compute/services/local-latency-monitor.js';
import { httpMetricsMiddleware } from './core/metrics/http-metrics.js';
import { REDIS } from './core/redis/redis.module.js';

async function bootstrap() {
  // Body parsing is disabled so Better Auth can read raw requests; JSON parsing is added after it.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false, bufferLogs: true });
  const env = app.get<Env>(ENV);
  app.useLogger(app.get(Logger));

  // Only reachable through the web app's proxy (loopback, or the private Docker network).
  app.set('trust proxy', 'loopback, uniquelocal');
  app.use(helmet({ contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false }));
  app.use(contextMiddleware);
  const latency = app.get(LocalLatencyMonitor);
  app.use(httpMetricsMiddleware(app.get(REDIS), (path, status, ms) => latency.record(path, status, ms, 100)));
  // Accounts are made by registering a new install (POST /api/v1/onboarding/register) or by the administrator, never by a visitor.
  app.getHttpAdapter().getInstance().all('/api/auth/sign-up/{*path}', (_req: unknown, res: { status: (code: number) => { json: (body: object) => void } }) => res.status(404).json({ code: 'NOT_FOUND', message: 'Not found' }));
  app.getHttpAdapter().getInstance().all('/api/auth/{*path}', toNodeHandler(async (request: Request) => sessionTokenForApps(request, await app.get<Auth>(AUTH).handler(request))));
  app.useBodyParser('json', { limit: '3mb' }); // file editor saves up to 2 MB of text
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();

  setupApiDocs(app);

  const server = await app.listen(env.API_PORT, env.API_HOST);
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  app.get(Logger).log(`API listening on http://${env.API_HOST}:${env.API_PORT}/api/v1`);
}

void bootstrap();
