// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ScheduledJob } from '@servix/types';
import type { jobSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/jobs — create or update a Servix job (written to root's crontab). */
@Injectable()
export class SaveJobCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof jobSchema>): Promise<ScheduledJob> {
    return this.host.run<ScheduledJob>('job.save', input.id ?? input.name, `${input.id ? 'Updated' : 'Created'} scheduled job ${input.name} (${input.schedule})`, '/v1/jobs/save', input, 60_000);
  }
}
