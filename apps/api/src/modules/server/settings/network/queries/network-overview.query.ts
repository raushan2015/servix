// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetworkOverview } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/network — interfaces, routes, DNS and any change waiting to be confirmed. */
@Injectable()
export class NetworkOverviewQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<NetworkOverview> {
    return this.agent.get<NetworkOverview>('/v1/network', 60_000);
  }
}
