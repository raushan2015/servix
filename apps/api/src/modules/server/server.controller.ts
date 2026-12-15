// Author: RAUSHAN KUMAR CHAUDHARY
import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HistoryWindow } from '@servix/types';
import { z } from 'zod';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { RefreshMetricsCommand } from './commands/refresh-metrics.command.js';
import { ListServersQuery } from './queries/list-servers.query.js';
import { ServerActivityQuery } from './queries/server-activity.query.js';
import { ServerHistoryQuery } from './queries/server-history.query.js';
import { ServerOverviewQuery } from './queries/server-overview.query.js';

const historyQuery = z.object({ window: z.enum(['1h', '6h', '1d', '7d']).default('1h') });
const activityQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(6) });

/** My Server (ROADMAP Phase 10). Read-only; owner and admin roles. */
@ApiTags('My Server')
@Controller('server')
@RequirePermission('server:read')
export class ServerController {
  constructor(
    private readonly servers: ListServersQuery,
    private readonly overview: ServerOverviewQuery,
    private readonly history: ServerHistoryQuery,
    private readonly activity: ServerActivityQuery,
    private readonly refresh: RefreshMetricsCommand,
  ) {}

  @ApiOperation({ summary: 'List servers' })
  @Get('servers')
  list() {
    return this.servers.run();
  }

  @ApiOperation({ summary: 'Get the My Server overview' })
  @Get('overview')
  get() {
    return this.overview.run();
  }

  @ApiOperation({ summary: 'Get CPU, memory, network and disk history' })
  @Get('history')
  series(@Query(zod(historyQuery)) q: { window: HistoryWindow }) {
    return this.history.run(q.window);
  }

  @ApiOperation({ summary: 'List recent server activity: boots, Docker, SSH logins, updates' })
  @Get('activity')
  recent(@Query(zod(activityQuery)) q: { limit: number }) {
    return this.activity.run(q.limit);
  }

  @ApiOperation({ summary: 'Detect hardware and read SMART again now' })
  @Post('refresh')
  @HttpCode(200)
  refreshNow() {
    return this.refresh.execute();
  }
}
