// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { RefreshMetricsCommand } from './commands/refresh-metrics.command.js';
import { ListServersQuery } from './queries/list-servers.query.js';
import { ServerActivityQuery } from './queries/server-activity.query.js';
import { ServerHistoryQuery } from './queries/server-history.query.js';
import { ServerOverviewQuery } from './queries/server-overview.query.js';
import { ServerController } from './server.controller.js';

@Module({
  controllers: [ServerController],
  providers: [ListServersQuery, ServerOverviewQuery, ServerHistoryQuery, ServerActivityQuery, RefreshMetricsCommand],
})
export class ServerModule {}
