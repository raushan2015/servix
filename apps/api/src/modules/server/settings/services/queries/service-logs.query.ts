// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/services/logs — recent log lines (journal or the syslog files). */
@Injectable()
export class ServiceLogsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string, lines = 200): Promise<{ lines: string[]; source: string }> {
    return this.agent.get<{ lines: string[]; source: string }>(`/v1/services/logs?name=${encodeURIComponent(name)}&lines=${lines}`, 30_000);
  }
}
