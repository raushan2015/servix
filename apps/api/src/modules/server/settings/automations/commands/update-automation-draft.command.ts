// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationPolicy, AutomationSummary, AutomationTrigger } from '@servix/types';
import type { updateAutomationDraftSchema } from '@servix/validation';
import type { z } from 'zod';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { notFound } from '../../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';
import { AutomationAccess, draftOnlySummary } from '../shared/automation-access.js';

/** PATCH /server/automations/:id — save edits to an automation draft without altering the published version. */
@Injectable()
export class UpdateAutomationDraftCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly agent: HostAgentClient,
    private readonly bus: DomainEventBus,
    private readonly access: AutomationAccess,
  ) {}

  async execute(automationId: string, patch: z.infer<typeof updateAutomationDraftSchema>): Promise<AutomationSummary> {
    const existing = await this.db.automationDraft.findFirst({ where: { automationId } });

    let base: {
      name: string;
      description: string;
      category: string;
      tags: string[];
      language: string;
      source: string;
      trigger: AutomationTrigger;
      policy: AutomationPolicy;
      note: string;
    };

    if (existing) {
      base = {
        name: existing.name,
        description: existing.description,
        category: existing.category,
        tags: existing.tags,
        language: existing.language,
        source: existing.source,
        trigger: existing.trigger as unknown as AutomationTrigger,
        policy: existing.policy as unknown as AutomationPolicy,
        note: existing.note,
      };
    } else {
      const host = await this.agent
        .get<{ summary: AutomationSummary; publishedSource: string | null; publishedPolicy: AutomationPolicy }>(
          `/v1/automations/detail?id=${encodeURIComponent(automationId)}&includeSource=true`,
        )
        .catch(() => null);
      if (!host) throw notFound('Automation');
      base = {
        name: host.summary.name,
        description: host.summary.description,
        category: host.summary.category,
        tags: host.summary.tags,
        language: host.summary.language,
        source: host.publishedSource ?? '',
        trigger: host.summary.trigger,
        policy: host.publishedPolicy,
        note: '',
      };
    }

    const nextPolicy = patch.policy ?? base.policy;
    if (nextPolicy.runAs === 'root') {
      await this.access.assertPrivileged();
    }

    const next = {
      name: patch.name ?? base.name,
      description: patch.description ?? base.description,
      category: patch.category ?? base.category,
      tags: patch.tags ?? base.tags,
      language: patch.language ?? base.language,
      source: patch.source ?? base.source,
      trigger: (patch.trigger ?? base.trigger) as object,
      policy: nextPolicy as object,
      note: patch.note ?? base.note,
    };

    const actor = currentActor();
    const saved = existing
      ? await this.db.automationDraft.update({
          where: { id: existing.id },
          data: { ...next, updatedById: actor.id },
        })
      : await this.db.automationDraft.create({
          data: {
            organizationId: currentOrgId(),
            automationId,
            ...next,
            createdById: actor.id,
            updatedById: actor.id,
          },
        });

    this.bus.emit('automation.draft_saved', {
      orgId: currentOrgId(),
      actor,
      automationId,
      name: saved.name,
      privileged: nextPolicy.runAs === 'root',
    });

    return draftOnlySummary(saved);
  }
}
