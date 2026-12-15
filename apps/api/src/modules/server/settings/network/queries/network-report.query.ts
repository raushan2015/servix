// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/network/report — plain-text network report (Generate Network Report). */
@Injectable()
export class NetworkReportQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<{ text: string; name: string }> {
    return this.agent.get<{ text: string; name: string }>('/v1/network/report', 180_000);
  }
}
