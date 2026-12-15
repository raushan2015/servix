// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { environmentSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/system/environment — replace /etc/environment variables. */
@Injectable()
export class SetEnvironmentCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof environmentSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('system.environment', '/etc/environment', `Updated /etc/environment (${input.vars.length} variables)`, '/v1/environment', input, 60_000);
  }
}
