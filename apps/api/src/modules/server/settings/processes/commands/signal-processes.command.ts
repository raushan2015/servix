// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ProcessSignalResult } from '@servix/types';
import type { processSignalSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/processes/signal — send a signal (terminate, kill, …) to processes. */
@Injectable()
export class SignalProcessesCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof processSignalSchema>): Promise<ProcessSignalResult> {
    return this.host.run<ProcessSignalResult>('process.signal', input.pids.join(','), `Sent SIG${input.signal} to process${input.pids.length === 1 ? '' : 'es'} ${input.pids.slice(0, 10).join(', ')}${input.pids.length > 10 ? '…' : ''}`, '/v1/procs/signal', input, 30_000);
  }
}
