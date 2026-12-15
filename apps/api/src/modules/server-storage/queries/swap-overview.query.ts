// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SwapOverview } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/storage/swap — swap areas, their use, memory and swappiness. */
@Injectable()
export class SwapOverviewQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<SwapOverview> {
    return this.agent.get<SwapOverview>('/v1/storage/swap');
  }
}
