// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationSummary } from '@servix/types';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';
import { AutomationAccess } from '../shared/automation-access.js';

/** DELETE /server/automations/:id — delete an automation (draft + published host state). */
@Injectable()
export class DeleteAutomationCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly host: HostActions,
    private readonly bus: DomainEventBus,
    private readonly access: AutomationAccess,
  ) {}

  async execute(automationId: string): Promise<{ ok: true }> {
    const draft = await this.db.automationDraft.findFirst({ where: { automationId } });
    let name = draft?.name ?? automationId;
    let hostExists = false;

    try {
      const detail = await this.host.agent.get<{ summary: AutomationSummary }>(
        `/v1/automations/detail?id=${encodeURIComponent(automationId)}&includeSource=false`,
      );
      hostExists = true;
      name = detail.summary.name;
      if (detail.summary.privileged) {
        await this.access.assertPrivileged();
        await this.access.assertStepUp();
      }
    } catch {
      hostExists = false;
    }

    if (hostExists) {
      await this.host.run<{ ok: true }>(
        'automation.delete',
        automationId,
        `Deleted automation ${name}`,
        '/v1/automations/delete',
        { id: automationId },
        30_000,
      );
    }

    await this.db.automationDraft.deleteMany({ where: { automationId } });
    await this.db.automationNotificationRule.deleteMany({ where: { automationId } });

    this.bus.emit('automation.deleted', {
      orgId: currentOrgId(),
      actor: currentActor(),
      automationId,
      name,
    });
    return { ok: true };
  }
}
