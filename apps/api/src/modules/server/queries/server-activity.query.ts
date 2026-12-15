// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostActivityItem } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/activity — boots, Docker, SSH logins, package updates (from the host's own logs). */
@Injectable()
export class ServerActivityQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(limit: number): Promise<HostActivityItem[]> {
    return this.agent.get<HostActivityItem[]>(`/v1/activity?limit=${limit}`, 15_000);
  }
}
