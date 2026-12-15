// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SystemCronJob } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/automations/system-jobs — unmanaged Linux cron entries on the host (read-only). */
@Injectable()
export class ListSystemJobsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<SystemCronJob[]> {
    return this.agent.get<SystemCronJob[]>('/v1/automations/system-jobs');
  }
}
