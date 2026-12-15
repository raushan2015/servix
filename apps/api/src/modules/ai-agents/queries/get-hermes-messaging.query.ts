// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesMessagingOverview } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /ai-agents/hermes/messaging — gateway status, messaging platforms, and pairing state for Hermes Agent. */
@Injectable()
export class GetHermesMessagingQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<HermesMessagingOverview> {
    return this.agent.get<HermesMessagingOverview>('/v1/runtime/hermes/messaging', 60_000);
  }
}
