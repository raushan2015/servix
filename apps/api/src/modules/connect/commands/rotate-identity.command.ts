// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConnectIdentityView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';

@Injectable()
export class RotateIdentityCommand {
  constructor(
    private readonly identityService: ConnectIdentityService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(): Promise<ConnectIdentityView> {
    const orgId = currentOrgId();
    const updated = await this.identityService.rotateKeys(orgId);
    await this.recorder.record({
      orgId,
      kind: 'identity_rotated',
      detail: `Rotated cryptographic identity keys (${updated.fingerprint})`,
      eventName: 'connect.identity_rotated',
      eventPayload: { installationId: updated.installationId, fingerprint: updated.fingerprint },
    });
    return this.identityService.toView(updated);
  }
}
