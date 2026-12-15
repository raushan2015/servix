// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { jobEnableSchema, jobIdSchema, jobImportSchema, jobOutputQuery, jobRunsQuery, jobSchema } from '@servix/validation';
import type { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { DeleteJobCommand } from './commands/delete-job.command.js';
import { ImportJobsCommand } from './commands/import-jobs.command.js';
import { RunJobCommand } from './commands/run-job.command.js';
import { SaveJobCommand } from './commands/save-job.command.js';
import { SetJobEnabledCommand } from './commands/set-job-enabled.command.js';
import { JobOutputQuery } from './queries/job-output.query.js';
import { JobRunsQuery } from './queries/job-runs.query.js';
import { JobsOverviewQuery } from './queries/jobs-overview.query.js';

/**
 * My Server › Settings › Scheduled Jobs. Reads: server:read. Changes:
 * server:manage; writing a command that cron runs as root also needs step-up.
 */
@ApiTags('Server Settings › Scheduled Jobs')
@Controller('server/jobs')
export class ServerJobsController {
  constructor(
    private readonly overviewQ: JobsOverviewQuery,
    private readonly runsQ: JobRunsQuery,
    private readonly outputQ: JobOutputQuery,
    private readonly saveCmd: SaveJobCommand,
    private readonly enableCmd: SetJobEnabledCommand,
    private readonly deleteCmd: DeleteJobCommand,
    private readonly runCmd: RunJobCommand,
    private readonly importCmd: ImportJobsCommand,
  ) {}

  @ApiOperation({ summary: 'List scheduled jobs with last and next runs' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.overviewQ.run();
  }

  @ApiOperation({ summary: 'List a job\'s runs' })
  @Get('runs')
  @RequirePermission('server:read')
  runs(@Query(zod(jobRunsQuery)) q: z.infer<typeof jobRunsQuery>) {
    return this.runsQ.run(q.id, q.limit);
  }

  @ApiOperation({ summary: 'Get what a job run printed' })
  @Get('output')
  @RequirePermission('server:read')
  output(@Query(zod(jobOutputQuery)) q: z.infer<typeof jobOutputQuery>) {
    return this.outputQ.run(q.id, q.run);
  }

  @ApiOperation({ summary: 'Save a scheduled job' })
  @Post()
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  save(@Body(zod(jobSchema)) body: z.infer<typeof jobSchema>) {
    return this.saveCmd.execute(body);
  }

  @ApiOperation({ summary: 'Enable or disable a scheduled job' })
  @Post('enable')
  @HttpCode(200)
  @RequirePermission('server:manage')
  enable(@Body(zod(jobEnableSchema)) body: z.infer<typeof jobEnableSchema>) {
    return this.enableCmd.execute(body);
  }

  @ApiOperation({ summary: 'Delete a scheduled job' })
  @Post('delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  delete(@Body(zod(jobIdSchema)) body: z.infer<typeof jobIdSchema>) {
    return this.deleteCmd.execute(body);
  }

  @ApiOperation({ summary: 'Run a scheduled job now' })
  @Post('run')
  @HttpCode(200)
  @RequirePermission('server:manage')
  run(@Body(zod(jobIdSchema)) body: z.infer<typeof jobIdSchema>) {
    return this.runCmd.execute(body);
  }

  @ApiOperation({ summary: 'Import scheduled jobs' })
  @Post('import')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  import(@Body(zod(jobImportSchema)) body: z.infer<typeof jobImportSchema>) {
    return this.importCmd.execute(body);
  }
}
