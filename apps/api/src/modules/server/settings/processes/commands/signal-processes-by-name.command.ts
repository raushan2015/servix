// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ProcessSignalResult } from '@servix/types';
import type { processSignalByNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/processes/signal-name — signal every process with this name. */
@Injectable()
export class SignalProcessesByNameCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof processSignalByNameSchema>): Promise<ProcessSignalResult> {
    return this.host.run<ProcessSignalResult>('process.signal', input.name, `Sent SIG${input.signal} to every ${input.name} process`, '/v1/procs/signal-name', input, 30_000);
  }
}
