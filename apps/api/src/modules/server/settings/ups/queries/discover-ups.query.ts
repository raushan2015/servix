// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { UpsDiscoveryResult } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

@Injectable()
export class DiscoverUpsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<UpsDiscoveryResult> {
    return this.agent.get<UpsDiscoveryResult>('/v1/ups/discover', 30_000);
  }
}
