// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/jobs/output — what one run printed. */
@Injectable()
export class JobOutputQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(id: string, run: string): Promise<{ text: string; truncated: boolean }> {
    return this.agent.get<{ text: string; truncated: boolean }>(`/v1/jobs/output?id=${id}&run=${run}`, 30_000);
  }
}
