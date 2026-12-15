// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/system/report — plain-text system report (Generate Report). */
@Injectable()
export class SystemReportQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<{ text: string; name: string }> {
    return this.agent.get<{ text: string; name: string }>('/v1/system/report', 180_000);
  }
}
