// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { AutomationCapabilities } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/automations/capabilities — detected interpreters, cron daemon, timezone and allowlisted users. */
@Injectable()
export class GetCapabilitiesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<AutomationCapabilities> {
    return this.agent.get<AutomationCapabilities>('/v1/automations/capabilities');
  }
}
