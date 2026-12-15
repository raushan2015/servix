// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ServicesOverview } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/services — every service, init system and health of the ones that matter. */
@Injectable()
export class ServicesOverviewQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<ServicesOverview> {
    return this.agent.get<ServicesOverview>('/v1/services', 60_000);
  }
}
