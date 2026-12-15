// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { jobIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/jobs/delete — delete a job and its run outputs. */
@Injectable()
export class DeleteJobCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof jobIdSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('job.delete', input.id, `Deleted scheduled job ${input.id}`, '/v1/jobs/delete', input, 60_000);
  }
}
