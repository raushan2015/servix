// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { RestartServiceCommand } from './commands/restart-service.command.js';
import { RunHealthCheckCommand } from './commands/run-health-check.command.js';
import { SystemsMonitor } from './monitor/systems-monitor.js';
import { GetServiceQuery } from './queries/get-service.query.js';
import { ListAlertsQuery } from './queries/list-alerts.query.js';
import { ListServicesQuery } from './queries/list-services.query.js';
import { ListSystemEventsQuery } from './queries/list-system-events.query.js';
import { SystemResourcesQuery } from './queries/system-resources.query.js';
import { SystemsOverviewQuery } from './queries/systems-overview.query.js';
import { ResourceSampler } from './shared/resource-sampler.js';
import { SystemsController } from './systems.controller.js';

@Module({
  controllers: [SystemsController],
  providers: [
    SystemsMonitor,
    ResourceSampler,
    SystemsOverviewQuery,
    ListServicesQuery,
    GetServiceQuery,
    ListAlertsQuery,
    SystemResourcesQuery,
    ListSystemEventsQuery,
    RunHealthCheckCommand,
    RestartServiceCommand,
  ],
  exports: [ResourceSampler],
})
export class SystemsModule {}
