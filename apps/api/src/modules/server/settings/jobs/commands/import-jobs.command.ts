// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { jobImportSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/jobs/import — import jobs from this page's export or crontab lines. */
@Injectable()
export class ImportJobsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof jobImportSchema>): Promise<{ imported: number }> {
    return this.host.run<{ imported: number }>('job.import', 'jobs', 'Imported scheduled jobs', '/v1/jobs/import', input, 120_000);
  }
}
