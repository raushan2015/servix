// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesMessagingOverview } from '@servix/types';
import type { UpdateHermesPlatformInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** PUT /ai-agents/hermes/messaging/platforms/:platform — update credentials, allowlists, and enablement. */
@Injectable()
export class UpdateHermesPlatformCommand {
  constructor(private readonly actions: HostActions) {}

  execute(platform: string, input: UpdateHermesPlatformInput): Promise<HermesMessagingOverview> {
    return this.actions.run<HermesMessagingOverview>(
      'ai_agent.hermes_messaging_platform_updated',
      platform,
      `Updated Hermes messaging platform ${platform}`,
      '/v1/runtime/hermes/messaging/platform',
      { platform, ...input },
      90_000,
    );
  }
}
