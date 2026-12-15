// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ScheduledJob } from '@servix/types';
import type { jobEnableSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/jobs/enable — enable or disable a job. */
@Injectable()
export class SetJobEnabledCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof jobEnableSchema>): Promise<ScheduledJob> {
    return this.host.run<ScheduledJob>('job.enable', input.id, `${input.enabled ? 'Enabled' : 'Disabled'} scheduled job ${input.id}`, '/v1/jobs/enable', input, 60_000);
  }
}
