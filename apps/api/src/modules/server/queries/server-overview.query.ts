// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostOverview } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/overview — everything on the My Server dashboard except history and activity. */
@Injectable()
export class ServerOverviewQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<HostOverview> {
    return this.agent.get<HostOverview>('/v1/overview');
  }
}
