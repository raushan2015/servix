// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationSummary } from '@servix/types';
import type { createAutomationSchema } from '@servix/validation';
import type { z } from 'zod';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { AutomationAccess, draftOnlySummary } from '../shared/automation-access.js';

/** POST /server/automations — create a new unpublished automation draft (never auto-publishes). */
@Injectable()
export class CreateAutomationCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly bus: DomainEventBus,
    private readonly access: AutomationAccess,
  ) {}

  async execute(input: z.infer<typeof createAutomationSchema>): Promise<AutomationSummary> {
    if (input.policy.runAs === 'root') {
      await this.access.assertPrivileged();
    }
    const actor = currentActor();
    const automationId = input.id ?? randomBytes(6).toString('hex');
    const created = await this.db.automationDraft.create({
      data: {
        organizationId: currentOrgId(),
        automationId,
        name: input.name,
        description: input.description,
        category: input.category,
        tags: input.tags,
        language: input.language,
        source: input.source,
        trigger: input.trigger as object,
        policy: input.policy as object,
        note: input.note ?? '',
        createdById: actor.id,
        updatedById: actor.id,
      },
    });
    this.bus.emit('automation.draft_saved', {
      orgId: currentOrgId(),
      actor,
      automationId,
      name: input.name,
      privileged: input.policy.runAs === 'root',
    });
    return draftOnlySummary(created);
  }
}
