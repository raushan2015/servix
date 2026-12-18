// Author: RAUSHAN KUMAR CHAUDHARY
import { ResourceManagerController } from './resource-manager.controller.js';
import { ResourceManagerQuery } from './queries/resource-manager.query.js';
import { SaveResourcePolicyCommand } from './commands/save-resource-policy.command.js';
import { Module } from '@nestjs/common';
import { RefreshMetricsCommand } from './commands/refresh-metrics.command.js';
import { ListServersQuery } from './queries/list-servers.query.js';
import { ServerActivityQuery } from './queries/server-activity.query.js';
import { ServerHistoryQuery } from './queries/server-history.query.js';
import { ServerOverviewQuery } from './queries/server-overview.query.js';
import { ServerController } from './server.controller.js';

@Module({
  controllers: [ServerController, ResourceManagerController],
  providers: [ResourceManagerQuery, SaveResourcePolicyCommand, ListServersQuery, ServerOverviewQuery, ServerHistoryQuery, ServerActivityQuery, RefreshMetricsCommand],
})
export class ServerModule {}
