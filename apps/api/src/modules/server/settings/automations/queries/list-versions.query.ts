// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { AutomationVersion } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';
import { AutomationAccess } from '../shared/automation-access.js';

/** GET /server/automations/:id/versions — immutable published revisions for an automation. */
@Injectable()
export class ListVersionsQuery {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly access: AutomationAccess,
  ) {}

  async run(automationId: string): Promise<AutomationVersion[]> {
    const includeSource = this.access.canReadSourceAndLogs();
    const detail = await this.agent.get<{ versions: AutomationVersion[] }>(
      `/v1/automations/detail?id=${encodeURIComponent(automationId)}&includeSource=${includeSource ? 'true' : 'false'}`,
    );
    return detail.versions;
  }
}
