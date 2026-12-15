// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { JobRun } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/jobs/runs — run history of one job. */
@Injectable()
export class JobRunsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(id: string, limit: number): Promise<JobRun[]> {
    return this.agent.get<JobRun[]>(`/v1/jobs/runs?id=${encodeURIComponent(id)}&limit=${limit}`, 30_000);
  }
}
