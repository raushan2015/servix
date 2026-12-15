// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { logCustomPathSchema, logEntriesQuery, logSourceSchema } from '@servix/validation';
import type { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { AddLogFileCommand } from './commands/add-log-file.command.js';
import { ClearLogsCommand } from './commands/clear-logs.command.js';
import { RemoveLogFileCommand } from './commands/remove-log-file.command.js';
import { LogEntriesQuery } from './queries/log-entries.query.js';
import { LogSourcesQuery } from './queries/log-sources.query.js';
import { LogStatsQuery } from './queries/log-stats.query.js';

/** My Server › Settings › Logs. Reads: server:read. Changes: server:manage; deleting logs also step-up. */
@ApiTags('Server Settings › Logs')
@Controller('server/logs')
export class ServerLogsController {
  constructor(
    private readonly sourcesQ: LogSourcesQuery,
    private readonly statsQ: LogStatsQuery,
    private readonly entriesQ: LogEntriesQuery,
    private readonly clearCmd: ClearLogsCommand,
    private readonly addCmd: AddLogFileCommand,
    private readonly removeCmd: RemoveLogFileCommand,
  ) {}

  @ApiOperation({ summary: 'List log sources: journal, files, services, containers, kernel' })
  @Get('sources')
  @RequirePermission('server:read')
  sources() {
    return this.sourcesQ.run();
  }

  @ApiOperation({ summary: 'Get log entries per level and per hour over the last day' })
  @Get('stats')
  @RequirePermission('server:read')
  stats() {
    return this.statsQ.run();
  }

  @ApiOperation({ summary: 'List a log source\'s entries, filtered' })
  @Get('entries')
  @RequirePermission('server:read')
  entries(@Query(zod(logEntriesQuery)) q: z.infer<typeof logEntriesQuery>) {
    return this.entriesQ.run(q);
  }

  @ApiOperation({ summary: 'Clear a log' })
  @Post('clear')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  clear(@Body(zod(logSourceSchema)) body: z.infer<typeof logSourceSchema>) {
    return this.clearCmd.execute(body);
  }

  @ApiOperation({ summary: 'Watch another log file' })
  @Post('custom')
  @HttpCode(200)
  @RequirePermission('server:manage')
  add(@Body(zod(logCustomPathSchema)) body: z.infer<typeof logCustomPathSchema>) {
    return this.addCmd.execute(body);
  }

  @ApiOperation({ summary: 'Stop watching a log file' })
  @Post('custom/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  remove(@Body(zod(logCustomPathSchema)) body: z.infer<typeof logCustomPathSchema>) {
    return this.removeCmd.execute(body);
  }
}
