// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/firewall/install — install ufw or firewalld (background task). */
@Injectable()
export class InstallFirewallCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<HostTask> {
    return this.host.run<HostTask>('firewall.install', 'firewall', 'Started installing a firewall', '/v1/security/firewall/install', {}, 60_000);
  }
}
