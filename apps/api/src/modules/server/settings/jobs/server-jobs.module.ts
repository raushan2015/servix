// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { DeleteJobCommand } from './commands/delete-job.command.js';
import { ImportJobsCommand } from './commands/import-jobs.command.js';
import { RunJobCommand } from './commands/run-job.command.js';
import { SaveJobCommand } from './commands/save-job.command.js';
import { SetJobEnabledCommand } from './commands/set-job-enabled.command.js';
import { JobOutputQuery } from './queries/job-output.query.js';
import { JobRunsQuery } from './queries/job-runs.query.js';
import { JobsOverviewQuery } from './queries/jobs-overview.query.js';
import { ServerJobsController } from './server-jobs.controller.js';

@Module({ controllers: [ServerJobsController], providers: [DeleteJobCommand, ImportJobsCommand, RunJobCommand, SaveJobCommand, SetJobEnabledCommand, JobOutputQuery, JobRunsQuery, JobsOverviewQuery] })
export class ServerJobsModule {}
