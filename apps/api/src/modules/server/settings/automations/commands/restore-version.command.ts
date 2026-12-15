// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationPolicy, AutomationSummary, AutomationVersion } from '@servix/types';
import type { restoreVersionSchema } from '@servix/validation';
import type { z } from 'zod';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { notFound } from '../../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';
import { AutomationAccess, draftOnlySummary } from '../shared/automation-access.js';

/** POST /server/automations/:id/restore — load an earlier immutable version into a draft for review before publishing. */
@Injectable()
export class RestoreVersionCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly agent: HostAgentClient,
    private readonly bus: DomainEventBus,
    private readonly access: AutomationAccess,
  ) {}

  async execute(automationId: string, input: z.infer<typeof restoreVersionSchema>): Promise<AutomationSummary> {
    const host = await this.agent.get<{
      summary: AutomationSummary;
      publishedPolicy: AutomationPolicy;
      versions: AutomationVersion[];
    }>(`/v1/automations/detail?id=${encodeURIComponent(automationId)}&includeSource=true`);

    if (host.publishedPolicy.runAs === 'root') {
      await this.access.assertPrivileged();
    }

    const version = host.versions.find((v) => v.id === input.versionId);
    if (!version || typeof version.source !== 'string') {
      throw notFound('Automation version');
    }

    const actor = currentActor();
    const existing = await this.db.automationDraft.findFirst({ where: { automationId } });
    const data = {
      name: host.summary.name,
      description: host.summary.description,
      category: host.summary.category,
      tags: host.summary.tags,
      language: version.language,
      source: version.source,
      trigger: host.summary.trigger as object,
      policy: host.publishedPolicy as object,
      note: `Restored from v${version.version} (${version.id})`,
      updatedById: actor.id,
    };

    const saved = existing
      ? await this.db.automationDraft.update({ where: { id: existing.id }, data })
      : await this.db.automationDraft.create({
          data: {
            organizationId: currentOrgId(),
            automationId,
            ...data,
            createdById: actor.id,
          },
        });

    this.bus.emit('automation.draft_saved', {
      orgId: currentOrgId(),
      actor,
      automationId,
      name: saved.name,
      privileged: host.publishedPolicy.runAs === 'root',
    });

    return draftOnlySummary(saved);
  }
}
