// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { processReniceSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/processes/renice — change a process priority. */
@Injectable()
export class ReniceProcessCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof processReniceSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('process.renice', String(input.pid), `Set priority of process ${input.pid} to ${input.nice}`, '/v1/procs/renice', input, 30_000);
  }
}
