// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { AuditLogLine } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/security/audit-log — recent authentication, sudo, Fail2ban or firewall log lines. */
@Injectable()
export class AuditLogQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(category: string): Promise<AuditLogLine[]> {
    return this.agent.get<AuditLogLine[]>(`/v1/security/audit-log?category=${category}`, 30_000);
  }
}
