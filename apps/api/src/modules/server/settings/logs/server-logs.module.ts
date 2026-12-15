// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { AddLogFileCommand } from './commands/add-log-file.command.js';
import { ClearLogsCommand } from './commands/clear-logs.command.js';
import { RemoveLogFileCommand } from './commands/remove-log-file.command.js';
import { LogEntriesQuery } from './queries/log-entries.query.js';
import { LogSourcesQuery } from './queries/log-sources.query.js';
import { LogStatsQuery } from './queries/log-stats.query.js';
import { ServerLogsController } from './server-logs.controller.js';

@Module({ controllers: [ServerLogsController], providers: [AddLogFileCommand, ClearLogsCommand, RemoveLogFileCommand, LogEntriesQuery, LogSourcesQuery, LogStatsQuery] })
export class ServerLogsModule {}
