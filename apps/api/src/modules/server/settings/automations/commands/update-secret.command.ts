// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationSecretMeta } from '@servix/types';
import type { updateAutomationSecretSchema } from '@servix/validation';
import type { z } from 'zod';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { notFound } from '../../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** PATCH /server/automations/secrets/:secretId — update secret description or rotate its sealed value. */
@Injectable()
export class UpdateSecretCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly host: HostActions,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(secretId: string, input: z.infer<typeof updateAutomationSecretSchema>): Promise<AutomationSecretMeta> {
    const existing = await this.db.automationSecret.findFirst({ where: { id: secretId } });
    if (!existing) throw notFound('Automation secret');

    if (input.value !== undefined) {
      await this.host.run<{ ok: true }>(
        'automation_secret.rotate',
        existing.name,
        `Rotated automation secret ${existing.name}`,
        '/v1/automations/secrets/set',
        { secretId: existing.id, value: input.value },
        30_000,
      );
    }

    const updated = await this.db.automationSecret.update({
      where: { id: existing.id },
      data: {
        ...(input.description !== undefined ? { description: input.description } : {}),
      },
    });

    this.bus.emit('automation_secret.updated', {
      orgId: currentOrgId(),
      actor: currentActor(),
      secretId: updated.id,
      name: updated.name,
    });

    return {
      id: updated.id,
      name: updated.name,
      description: updated.description,
      scope: updated.scope === 'automation' ? 'automation' : 'global',
      automationId: updated.automationId,
      createdBy: updated.createdById,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }
}
