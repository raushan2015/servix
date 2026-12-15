// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/firewall/reload — reload the firewall rules. */
@Injectable()
export class ReloadFirewallCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('firewall.reload', 'firewall', 'Reloaded the firewall', '/v1/security/firewall/reload', {}, 60_000);
  }
}
