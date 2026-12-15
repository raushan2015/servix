// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationSecretMeta } from '@servix/types';
import type { createAutomationSecretSchema } from '@servix/validation';
import type { z } from 'zod';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { conflict } from '../../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/automations/secrets — create secret metadata and seal payload on host. */
@Injectable()
export class CreateSecretCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly host: HostActions,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: z.infer<typeof createAutomationSecretSchema>): Promise<AutomationSecretMeta> {
    const existing = await this.db.automationSecret.findFirst({ where: { name: input.name } });
    if (existing) throw conflict('SECRET_EXISTS', `A secret named "${input.name}" already exists`);

    const actor = currentActor();
    const row = await this.db.automationSecret.create({
      data: {
        organizationId: currentOrgId(),
        name: input.name,
        description: input.description,
        scope: input.scope,
        automationId: input.scope === 'automation' ? input.automationId : null,
        createdById: actor.id,
      },
    });

    try {
      await this.host.run<{ ok: true }>(
        'automation_secret.set',
        row.name,
        `Stored automation secret ${row.name}`,
        '/v1/automations/secrets/set',
        { secretId: row.id, value: input.value },
        30_000,
      );
    } catch (err) {
      await this.db.automationSecret.delete({ where: { id: row.id } }).catch(() => undefined);
      throw err;
    }

    this.bus.emit('automation_secret.created', {
      orgId: currentOrgId(),
      actor,
      secretId: row.id,
      name: row.name,
      scope: row.scope,
    });

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      scope: row.scope === 'automation' ? 'automation' : 'global',
      automationId: row.automationId,
      createdBy: row.createdById,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
