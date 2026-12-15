// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { jailToggleSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/jails — switch a Fail2ban jail on or off. */
@Injectable()
export class SetJailCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof jailToggleSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('fail2ban.jail', input.jail, `${input.enabled ? 'Enabled' : 'Disabled'} the Fail2ban jail ${input.jail}`, '/v1/security/jails', input, 90_000);
  }
}
