// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationSummary } from '@servix/types';
import type { enableAutomationSchema } from '@servix/validation';
import type { z } from 'zod';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { badRequest } from '../../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';
import { AutomationAccess } from '../shared/automation-access.js';

/** POST /server/automations/:id/enable — enable or disable an automation's schedule triggers. */
@Injectable()
export class EnableAutomationCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly host: HostActions,
    private readonly bus: DomainEventBus,
    private readonly access: AutomationAccess,
  ) {}

  async execute(automationId: string, input: z.infer<typeof enableAutomationSchema>): Promise<AutomationSummary> {
    let detail: { summary: AutomationSummary };
    try {
      detail = await this.host.agent.get<{ summary: AutomationSummary }>(
        `/v1/automations/detail?id=${encodeURIComponent(automationId)}&includeSource=false`,
      );
    } catch (err) {
      const draft = await this.db.automationDraft.findFirst({ where: { automationId } });
      if (draft) {
        throw badRequest('DRAFT_NOT_PUBLISHED', 'Publish this draft automation before enabling its schedule');
      }
      throw err;
    }
    if (input.enabled && detail.summary.privileged) {
      await this.access.assertPrivileged();
      await this.access.assertStepUp();
    }

    const updated = await this.host.run<AutomationSummary>(
      'automation.enable',
      automationId,
      `${input.enabled ? 'Enabled' : 'Disabled'} automation ${detail.summary.name}`,
      '/v1/automations/enable',
      { id: automationId, enabled: input.enabled },
      30_000,
    );

    this.bus.emit('automation.toggled', {
      orgId: currentOrgId(),
      actor: currentActor(),
      automationId,
      name: updated.name,
      enabled: updated.enabled,
    });
    return updated;
  }
}
