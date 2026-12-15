// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetworkItem } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/networks */
@Injectable()
export class ListNetworksQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<NetworkItem[]> {
    return this.agent.get<NetworkItem[]>(`/v1/docker/networks`);
  }
}
