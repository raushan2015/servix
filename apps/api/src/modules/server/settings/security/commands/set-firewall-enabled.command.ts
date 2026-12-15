// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import type { firewallEnabledSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/firewall/enabled — turn the firewall on (rolled back unless confirmed) or off. */
@Injectable()
export class SetFirewallEnabledCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof firewallEnabledSchema>): Promise<NetPending | { ok: true }> {
    return this.host.run<NetPending | { ok: true }>('firewall.enabled', 'firewall', `Turned the firewall ${input.enabled ? 'on' : 'off'}`, '/v1/security/firewall/enabled', input, 120_000);
  }
}
