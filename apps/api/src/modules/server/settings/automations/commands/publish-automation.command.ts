// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationPolicy, AutomationSummary, AutomationTrigger, AutomationVersion } from '@servix/types';
import type { publishAutomationSchema } from '@servix/validation';
import type { z } from 'zod';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { badRequest } from '../../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';
import { AutomationAccess } from '../shared/automation-access.js';

/** POST /server/automations/:id/publish — validate draft, stage immutable version on host and reconcile crontab. */
@Injectable()
export class PublishAutomationCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly host: HostActions,
    private readonly bus: DomainEventBus,
    private readonly access: AutomationAccess,
  ) {}

  async execute(
    automationId: string,
    input: z.infer<typeof publishAutomationSchema>,
  ): Promise<{ summary: AutomationSummary; version: AutomationVersion }> {
    const draft = await this.db.automationDraft.findFirst({ where: { automationId } });
    if (!draft) {
      throw badRequest('NO_DRAFT', 'Save a draft before publishing this automation');
    }

    const policy = draft.policy as unknown as AutomationPolicy;
    const trigger = draft.trigger as unknown as AutomationTrigger;
    if (policy.runAs === 'root') {
      await this.access.assertPrivileged();
    }

    const actor = currentActor();
    const res = await this.host.run<{ summary: AutomationSummary; version: AutomationVersion }>(
      'automation.publish',
      automationId,
      `Published automation ${draft.name} (run as ${policy.runAs})`,
      '/v1/automations/publish',
      {
        id: automationId,
        name: draft.name,
        description: draft.description,
        category: draft.category,
        tags: draft.tags,
        language: draft.language,
        source: draft.source,
        trigger,
        policy,
        note: input.note || draft.note || '',
        enableSchedule: input.enableSchedule,
        authoredBy: actor.id,
        authoredByName: actor.name,
      },
      60_000,
    );

    // Clear draft after successful host publish so `hasDraftChanges` resets cleanly.
    await this.db.automationDraft.delete({ where: { id: draft.id } });

    this.bus.emit('automation.published', {
      orgId: currentOrgId(),
      actor,
      automationId,
      name: res.summary.name,
      versionId: res.version.id,
      version: res.version.version,
      privileged: res.summary.privileged,
      enabled: res.summary.enabled,
    });
    return res;
  }
}
