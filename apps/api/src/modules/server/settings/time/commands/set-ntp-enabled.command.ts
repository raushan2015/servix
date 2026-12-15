// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ntpEnabledSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/time/ntp — turn NTP synchronization on or off. */
@Injectable()
export class SetNtpEnabledCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof ntpEnabledSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('time.ntp', 'ntp', `${input.enabled ? 'Enabled' : 'Disabled'} NTP synchronization`, '/v1/time/ntp', input, 60_000);
  }
}
