// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SecurityOverview } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/security — firewall, Fail2ban, AppArmor/SELinux, open ports, audit checks and security updates. */
@Injectable()
export class SecurityOverviewQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<SecurityOverview> {
    return this.agent.get<SecurityOverview>('/v1/security', 90_000);
  }
}
