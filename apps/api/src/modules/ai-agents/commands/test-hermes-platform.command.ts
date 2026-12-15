// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesMessagingActionResult } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** POST /ai-agents/hermes/messaging/platforms/:platform/test — test connectivity and authorization posture. */
@Injectable()
export class TestHermesPlatformCommand {
  constructor(private readonly agent: HostAgentClient) {}

  execute(platform: string): Promise<HermesMessagingActionResult> {
    return this.agent.post<HermesMessagingActionResult>('/v1/runtime/hermes/messaging/platform/test', { platform }, 45_000);
  }
}
