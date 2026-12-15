// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationRunStarted, AutomationSummary } from '@servix/types';
import type { runAutomationSchema } from '@servix/validation';
import type { z } from 'zod';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { badRequest } from '../../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';
import { AutomationAccess } from '../shared/automation-access.js';

/** POST /server/automations/:id/run — trigger a durable server-side manual execution. */
@Injectable()
export class RunAutomationCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly host: HostActions,
    private readonly bus: DomainEventBus,
    private readonly access: AutomationAccess,
  ) {}

  async execute(automationId: string, input: z.infer<typeof runAutomationSchema>): Promise<AutomationRunStarted> {
    let detail: { summary: AutomationSummary };
    try {
      detail = await this.host.agent.get<{ summary: AutomationSummary }>(
        `/v1/automations/detail?id=${encodeURIComponent(automationId)}&includeSource=false`,
      );
    } catch (err) {
      const draft = await this.db.automationDraft.findFirst({ where: { automationId } });
      if (draft) {
        throw badRequest('DRAFT_NOT_PUBLISHED', 'Publish this draft automation before running it');
      }
      throw err;
    }
    if (detail.summary.privileged) {
      await this.access.assertPrivileged();
      await this.access.assertStepUp();
    }

    const actor = currentActor();
    const res = await this.host.run<AutomationRunStarted>(
      'automation.run',
      automationId,
      `Started automation ${detail.summary.name}`,
      '/v1/automations/run',
      {
        id: automationId,
        versionId: input.versionId,
        idempotencyKey: input.idempotencyKey,
        actorId: actor.id,
        actorName: actor.name,
      },
      30_000,
    );

    this.bus.emit('automation.run_requested', {
      orgId: currentOrgId(),
      actor,
      automationId,
      runId: res.runId,
      versionId: input.versionId ?? detail.summary.currentVersionId,
      privileged: detail.summary.privileged,
    });
    return res;
  }
}
