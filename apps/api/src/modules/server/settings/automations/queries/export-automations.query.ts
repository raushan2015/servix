// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type {
  AutomationExportBundle,
  AutomationExportItem,
  AutomationPolicy,
  AutomationsOverview,
  AutomationSummary,
} from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';
import { draftToPayload } from '../shared/automation-access.js';

/** GET /server/automations/export — export selected non-secret script definitions. */
@Injectable()
export class ExportAutomationsQuery {
  constructor(
    private readonly agent: HostAgentClient,
    @Inject(TENANT_DB) private readonly db: TenantDb,
  ) {}

  async run(idsParam?: string): Promise<AutomationExportBundle> {
    const selectedIds = idsParam
      ? new Set(
          idsParam
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        )
      : null;

    const [overview, drafts] = await Promise.all([
      this.agent.get<AutomationsOverview>('/v1/automations'),
      this.db.automationDraft.findMany(),
    ]);

    const items: AutomationExportItem[] = [];
    const seen = new Set<string>();

    for (const a of overview.automations) {
      if (selectedIds && !selectedIds.has(a.id)) continue;
      seen.add(a.id);
      const detail = await this.agent.get<{
        summary: AutomationSummary;
        publishedSource: string | null;
        publishedPolicy: AutomationPolicy;
      }>(`/v1/automations/detail?id=${encodeURIComponent(a.id)}&includeSource=true`);
      const { secretBindings: _omitted, ...safePolicy } = detail.publishedPolicy;
      items.push({
        name: detail.summary.name,
        description: detail.summary.description,
        category: detail.summary.category,
        tags: detail.summary.tags,
        language: detail.summary.language,
        source: detail.publishedSource ?? '',
        trigger: detail.summary.trigger,
        policy: safePolicy,
      });
    }

    for (const d of drafts) {
      if (seen.has(d.automationId)) continue;
      if (selectedIds && !selectedIds.has(d.automationId)) continue;
      const p = draftToPayload(d);
      const { secretBindings: _omitted, ...safePolicy } = p.policy;
      items.push({
        name: p.name,
        description: p.description,
        category: p.category,
        tags: p.tags,
        language: p.language,
        source: p.source,
        trigger: p.trigger,
        policy: safePolicy,
      });
    }

    return {
      format: 'servix-automations-v1',
      exportedAt: new Date().toISOString(),
      automations: items,
    };
  }
}
