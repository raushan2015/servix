// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { logCustomPathSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/logs/custom/remove — stop watching a custom log file. */
@Injectable()
export class RemoveLogFileCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof logCustomPathSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('logs.custom.remove', input.path, `Removed custom log ${input.path}`, '/v1/logs/custom/remove', input, 30_000);
  }
}
