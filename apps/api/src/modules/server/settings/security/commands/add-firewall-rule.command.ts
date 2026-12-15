// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import type { firewallRuleSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/firewall/rules — add a firewall rule (rolled back unless confirmed). */
@Injectable()
export class AddFirewallRuleCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof firewallRuleSchema>): Promise<NetPending> {
    return this.host.run<NetPending>('firewall.rule.add', input.port || input.source || 'rule', `Firewall: ${input.action} ${input.direction} ${input.port || 'any'}${input.source ? ` from ${input.source}` : ''}`, '/v1/security/firewall/rules', input, 120_000);
  }
}
