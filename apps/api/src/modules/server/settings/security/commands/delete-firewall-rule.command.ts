// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import type { firewallRuleIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/firewall/rules/delete — delete a firewall rule (rolled back unless confirmed). */
@Injectable()
export class DeleteFirewallRuleCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof firewallRuleIdSchema>): Promise<NetPending> {
    return this.host.run<NetPending>('firewall.rule.delete', input.id, `Deleted firewall rule ${input.id}`, '/v1/security/firewall/rules/delete', input, 120_000);
  }
}
