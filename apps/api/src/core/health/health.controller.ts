// Author: RAUSHAN KUMAR CHAUDHARY
import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Redis } from 'ioredis';
import { Public } from '../auth/decorators.js';
import { PrismaService } from '../database/prisma.service.js';
import { REDIS } from '../redis/redis.module.js';

async function check(fn: () => Promise<unknown>) {
  const t = performance.now();
  try {
    await fn();
    return { status: 'up' as const, latencyMs: Math.round(performance.now() - t) };
  } catch (err) {
    return { status: 'down' as const, error: err instanceof Error ? err.message : String(err) };
  }
}

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** Process is alive (liveness probe). */
  @ApiOperation({ summary: 'Check that the API is up' })
  @Get('live')
  live() {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
  }

  /** Dependencies reachable (readiness probe). 503 when any is down. */
  @ApiOperation({ summary: 'Check that the API and its database and Redis are ready' })
  @Get(['ready', ''])
  async ready() {
    const [database, redis] = await Promise.all([
      check(() => this.prisma.$queryRaw`SELECT 1`),
      check(() => this.redis.ping()),
    ]);
    const body = { status: database.status === 'up' && redis.status === 'up' ? 'ok' : 'degraded', checks: { database, redis } };
    if (body.status !== 'ok') throw new ServiceUnavailableException(body);
    return body;
  }
}
