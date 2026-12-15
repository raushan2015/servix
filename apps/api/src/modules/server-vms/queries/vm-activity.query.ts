// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmActivity } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/activity — starts, stops, restarts and snapshots. */
@Injectable()
export class VmActivityQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(limit: number): Promise<VmActivity[]> {
    return this.agent.get<VmActivity[]>(`/v1/vms/activity?limit=${limit}`);
  }
}
