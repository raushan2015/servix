// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesConfigOverview } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /ai-agents/hermes — non-secret configuration and session status of the managed Hermes Agent runtime. */
@Injectable()
export class GetHermesConfigQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<HermesConfigOverview> {
    return this.agent.get<HermesConfigOverview>('/v1/runtime/hermes/config', 60_000);
  }
}
