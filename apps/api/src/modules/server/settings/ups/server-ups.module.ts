// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { DiscoverUpsQuery } from './queries/discover-ups.query.js';
import { UpsOverviewQuery } from './queries/ups-overview.query.js';
import { RunUpsActionCommand } from './commands/run-ups-action.command.js';
import { SaveUpsCommand } from './commands/save-ups.command.js';
import { SaveUpsGlobalCommand } from './commands/save-ups-global.command.js';
import { ServerUpsController } from './server-ups.controller.js';

@Module({
  controllers: [ServerUpsController],
  providers: [
    UpsOverviewQuery,
    DiscoverUpsQuery,
    SaveUpsCommand,
    RunUpsActionCommand,
    SaveUpsGlobalCommand,
  ],
  exports: [UpsOverviewQuery],
})
export class ServerUpsModule {}
