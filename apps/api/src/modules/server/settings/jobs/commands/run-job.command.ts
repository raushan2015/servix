// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { jobIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/jobs/run — start a job now (in the background). */
@Injectable()
export class RunJobCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof jobIdSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('job.run', input.id, `Started scheduled job ${input.id}`, '/v1/jobs/run', input, 60_000);
  }
}
