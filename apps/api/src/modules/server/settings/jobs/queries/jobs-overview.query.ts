// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { JobsOverview } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/jobs — every cron job with last/next run, and run statistics. */
@Injectable()
export class JobsOverviewQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<JobsOverview> {
    return this.agent.get<JobsOverview>('/v1/jobs', 30_000);
  }
}
