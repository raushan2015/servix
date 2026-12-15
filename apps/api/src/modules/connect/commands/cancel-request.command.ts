// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectRequestView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { conflict, notFound } from '../../../core/errors/problem.js';
import { signEd25519 } from '../shared/connect-crypto.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toRequestView } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';

@Injectable()
export class CancelRequestCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(id: string): Promise<ConnectRequestView> {
    const orgId = currentOrgId();
    const existing = await this.db.connectRequest.findFirst({ where: { id } });
    if (!existing) throw notFound('Connection request not found');
    if (existing.direction !== 'outgoing' || !['connecting', 'pending_approval'].includes(existing.status)) {
      throw conflict('REQUEST_NOT_CANCELLABLE', 'Only pending outgoing connection requests can be cancelled');
    }

    const updated = await this.db.connectRequest.update({
      where: { id: existing.id },
      data: { status: 'cancelled', respondedAt: new Date() },
    });

    const targetReqId = existing.remoteRequestId ?? existing.id;
    const identity = await this.identityService.getHostIdentity();
    if (identity) {
      const nonce = randomBytes(16).toString('base64url');
      const timestamp = new Date().toISOString();
      const canonical = `servix-cancel-v1:${targetReqId}:${identity.installationId}:${timestamp}:${nonce}`;
      const signature = signEd25519(this.identityService.unsealPrivateKey(identity), canonical);
      await this.peerClient
        .requestJson({
          baseUrl: existing.peerAddress,
          method: 'POST',
          path: `/api/v1/connect/peer/requests/${targetReqId}/cancel`,
          body: {
            requesterInstallationId: identity.installationId,
            timestamp,
            nonce,
            signature,
          },
          timeoutMs: 5_000,
        })
        .catch(() => undefined);
    }

    await this.recorder.record({
      orgId,
      peerInstallationId: existing.peerInstallationId,
      peerName: existing.peerDisplayName,
      kind: 'request_cancelled',
      detail: `Cancelled outgoing request to ${existing.peerDisplayName}`,
      eventName: 'connect.request_cancelled',
      eventPayload: {
        requestId: existing.id,
        peerInstallationId: existing.peerInstallationId,
        peerName: existing.peerDisplayName,
      },
    });

    return toRequestView(updated);
  }
}
