// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { serviceCommandSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/services/command — an allow-listed systemctl / init-script subcommand for one service. */
@Injectable()
export class RunServiceCommandCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof serviceCommandSchema>): Promise<{ code: number | null; output: string }> {
    return this.host.run<{ code: number | null; output: string }>('service.command', input.name, `Ran "${input.command}" for ${input.name}`, '/v1/services/command', input, 90_000);
  }
}
