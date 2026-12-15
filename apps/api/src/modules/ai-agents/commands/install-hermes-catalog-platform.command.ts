// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesMessagingActionResult } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /ai-agents/hermes/messaging/catalog/:name/install — install a catalog messaging adapter into Hermes. */
@Injectable()
export class InstallHermesCatalogPlatformCommand {
  constructor(private readonly actions: HostActions) {}

  execute(name: string): Promise<HermesMessagingActionResult> {
    return this.actions.run<HermesMessagingActionResult>(
      'ai_agent.hermes_messaging_catalog_installed',
      name,
      `Installed Hermes messaging adapter ${name}`,
      '/v1/runtime/hermes/messaging/catalog/install',
      { name },
      180_000,
    );
  }
}
