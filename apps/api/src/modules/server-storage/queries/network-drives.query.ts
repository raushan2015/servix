// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetworkDrivesOverview } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/storage/network-drives — NFS and SMB shares of other machines mounted (or saved) here. */
@Injectable()
export class NetworkDrivesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<NetworkDrivesOverview> {
    return this.agent.get<NetworkDrivesOverview>('/v1/storage/network-drives', 60_000);
  }
}
