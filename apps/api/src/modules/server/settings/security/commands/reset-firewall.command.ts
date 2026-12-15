// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/firewall/reset — delete every ufw rule and turn it off (rolled back unless confirmed). */
@Injectable()
export class ResetFirewallCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<NetPending> {
    return this.host.run<NetPending>('firewall.reset', 'firewall', 'Reset the firewall', '/v1/security/firewall/reset', {}, 120_000);
  }
}
