// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectIdentityView } from '@servix/types';
import type { UpdateConnectIdentityInput } from '@servix/validation';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { MdnsDiscoveryService } from '../discovery/mdns.service.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';

@Injectable()
export class UpdateIdentityCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly identityService: ConnectIdentityService,
    private readonly mdns: MdnsDiscoveryService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(input: UpdateConnectIdentityInput): Promise<ConnectIdentityView> {
    const orgId = currentOrgId();
    const existing = await this.identityService.ensureIdentity(orgId);
    const changes = Object.keys(input).filter((k) => input[k as keyof UpdateConnectIdentityInput] !== undefined);
    const updated = await this.db.connectIdentity.update({
      where: { id: existing.id },
      data: {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.roleLabel !== undefined ? { roleLabel: input.roleLabel } : {}),
        ...(input.customRoleLabel !== undefined ? { customRoleLabel: input.customRoleLabel } : {}),
        ...(input.discoveryEnabled !== undefined ? { discoveryEnabled: input.discoveryEnabled } : {}),
        ...(input.heartbeatIntervalSec !== undefined ? { heartbeatIntervalSec: input.heartbeatIntervalSec } : {}),
      },
    });
    if (input.discoveryEnabled !== undefined) {
      await this.mdns.syncResponder().catch(() => undefined);
    }
    if (changes.length) {
      await this.recorder.record({
        orgId,
        kind: 'identity_updated',
        detail: `Updated installation settings (${changes.join(', ')})`,
        eventName: 'connect.identity_updated',
        eventPayload: { installationId: updated.installationId, changes },
      });
    }
    return this.identityService.toView(updated);
  }
}
