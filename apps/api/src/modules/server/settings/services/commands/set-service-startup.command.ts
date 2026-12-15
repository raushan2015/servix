// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { serviceStartupSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/services/startup — start at boot, not, or mask. */
@Injectable()
export class SetServiceStartupCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof serviceStartupSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('service.startup', input.name, `Set ${input.name} to ${input.mode === 'enabled' ? 'start at boot' : input.mode === 'disabled' ? 'not start at boot' : 'masked'}`, '/v1/services/startup', input, 150_000);
  }
}
