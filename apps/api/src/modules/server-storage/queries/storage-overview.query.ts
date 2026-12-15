// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { StorageOverview } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/storage — drives, partitions and totals. */
@Injectable()
export class StorageOverviewQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<StorageOverview> {
    return this.agent.get<StorageOverview>('/v1/storage', 60_000);
  }
}
