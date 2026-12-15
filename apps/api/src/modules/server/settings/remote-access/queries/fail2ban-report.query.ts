// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/remote-access/fail2ban/report — full fail2ban-client status of the sshd jail. */
@Injectable()
export class Fail2banReportQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<{ text: string }> {
    return this.agent.get<{ text: string }>('/v1/fail2ban/report', 30_000);
  }
}
