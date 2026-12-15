// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConnectPairingCodeView } from '@servix/types';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';

@Injectable()
export class CreatePairingCodeCommand {
  constructor(
    private readonly identityService: ConnectIdentityService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(): Promise<ConnectPairingCodeView> {
    const orgId = currentOrgId();
    const userId = currentContext().userId ?? null;
    await this.identityService.ensureIdentity(orgId);
    const created = await this.identityService.createPairingCode(orgId, userId);
    await this.recorder.record({
      orgId,
      kind: 'pairing_code_created',
      detail: `Created short-lived pairing code ${created.hint}`,
      eventName: 'connect.pairing_code_created',
      eventPayload: { hint: created.hint, expiresAt: created.expiresAt },
    });
    return created;
  }
}
