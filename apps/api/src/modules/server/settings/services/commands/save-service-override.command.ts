// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { serviceOverrideSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/services/override — save or remove the drop-in override. */
@Injectable()
export class SaveServiceOverrideCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof serviceOverrideSchema>): Promise<{ ok: true; path: string }> {
    return this.host.run<{ ok: true; path: string }>('service.override', input.name, input.text.trim() ? `Edited the ${input.name} override` : `Removed the ${input.name} override`, '/v1/services/override', input, 90_000);
  }
}
