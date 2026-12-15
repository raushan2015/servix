// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { logSourceSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/logs/clear — empty a log file, container log or the archived journal. */
@Injectable()
export class ClearLogsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof logSourceSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('logs.clear', input.source, `Deleted logs: ${input.source}`, '/v1/logs/clear', input, 180_000);
  }
}
