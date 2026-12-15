// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { notFound } from '../../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** DELETE /server/automations/secrets/:secretId — remove secret metadata and host sealed payload. */
@Injectable()
export class DeleteSecretCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly host: HostActions,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(secretId: string): Promise<{ ok: true }> {
    const existing = await this.db.automationSecret.findFirst({ where: { id: secretId } });
    if (!existing) throw notFound('Automation secret');

    await this.host.run<{ ok: true }>(
      'automation_secret.delete',
      existing.name,
      `Deleted automation secret ${existing.name}`,
      '/v1/automations/secrets/delete',
      { secretId: existing.id },
      30_000,
    );

    await this.db.automationSecret.delete({ where: { id: existing.id } });

    this.bus.emit('automation_secret.deleted', {
      orgId: currentOrgId(),
      actor: currentActor(),
      secretId: existing.id,
      name: existing.name,
    });

    return { ok: true };
  }
}
