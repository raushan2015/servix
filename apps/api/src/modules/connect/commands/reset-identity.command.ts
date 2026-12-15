// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConnectIdentityView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';

@Injectable()
export class ResetIdentityCommand {
  constructor(
    private readonly identityService: ConnectIdentityService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(): Promise<ConnectIdentityView> {
    const orgId = currentOrgId();
    const { oldInstallationId, identity } = await this.identityService.resetIdentity(orgId);
    await this.recorder.record({
      orgId,
      kind: 'identity_reset',
      detail: `Reset installation identity from ${oldInstallationId} to ${identity.installationId}`,
      eventName: 'connect.identity_reset',
      eventPayload: {
        oldInstallationId,
        newInstallationId: identity.installationId,
        fingerprint: identity.fingerprint,
      },
    });
    return this.identityService.toView(identity);
  }
}
