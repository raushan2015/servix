// Author: RAUSHAN KUMAR CHAUDHARY
import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { RestartServiceCommand } from './commands/restart-service.command.js';
import { RunHealthCheckCommand } from './commands/run-health-check.command.js';
import { GetServiceQuery } from './queries/get-service.query.js';
import { ListAlertsQuery } from './queries/list-alerts.query.js';
import { ListServicesQuery } from './queries/list-services.query.js';
import { ListSystemEventsQuery } from './queries/list-system-events.query.js';
import { SystemResourcesQuery } from './queries/system-resources.query.js';
import { SystemsOverviewQuery } from './queries/systems-overview.query.js';

const eventsQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) });
const resourcesQuery = z.object({ window: z.enum(['now', '24h']).default('now') });
const serviceKey = z.string().regex(/^[a-z0-9-]{1,64}$/, 'Invalid service key').meta({ example: 'control-plane-api' });

@ApiTags('Systems')
@Controller('systems')
export class SystemsController {
  constructor(
    private readonly overviewQuery: SystemsOverviewQuery,
    private readonly listServices: ListServicesQuery,
    private readonly getService: GetServiceQuery,
    private readonly listAlerts: ListAlertsQuery,
    private readonly resourcesQuery: SystemResourcesQuery,
    private readonly listEvents: ListSystemEventsQuery,
    private readonly healthCheck: RunHealthCheckCommand,
    private readonly restart: RestartServiceCommand,
  ) {}

  @ApiOperation({ summary: 'Get the Systems KPI cards' })
  @Get('overview')
  @RequirePermission('systems:read')
  overview() {
    return this.overviewQuery.run();
  }

  @ApiOperation({ summary: 'List Servix\'s services' })
  @Get('services')
  @RequirePermission('systems:read')
  services() {
    return this.listServices.run();
  }

  @ApiOperation({ summary: 'Get a service: overview, metrics, logs, config' })
  @Get('services/:key')
  @RequirePermission('systems:read')
  service(@Param('key', zod(serviceKey)) key: string) {
    return this.getService.run(key);
  }

  @ApiOperation({ summary: 'Run a service\'s health check now' })
  @Post('services/:key/health-check')
  @HttpCode(200)
  @RequirePermission('systems:operate')
  check(@Param('key', zod(serviceKey)) key: string) {
    return this.healthCheck.execute(key);
  }

  /** Restarts the service's container on this server (host agent): owner only. */
  @ApiOperation({ summary: 'Restart a service\'s container' })
  @Post('services/:key/restart')
  @HttpCode(200)
  @RequirePermission('server:manage')
  restartService(@Param('key', zod(serviceKey)) key: string) {
    return this.restart.execute(key);
  }

  @ApiOperation({ summary: 'List unresolved alerts, newest first' })
  @Get('alerts')
  @RequirePermission('systems:read')
  alerts() {
    return this.listAlerts.run();
  }

  @ApiOperation({ summary: 'Get resource gauges' })
  @Get('resources')
  @RequirePermission('systems:read')
  resources(@Query(zod(resourcesQuery)) q: { window: 'now' | '24h' }) {
    return this.resourcesQuery.run(q.window);
  }

  @ApiOperation({ summary: 'List recent system events, newest first' })
  @Get('events')
  @RequirePermission('systems:read')
  events(@Query(zod(eventsQuery)) q: { limit: number }) {
    return this.listEvents.run(q.limit);
  }
}
