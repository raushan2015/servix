// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectRequestView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { conflict, notFound } from '../../../core/errors/problem.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { toRequestView } from '../shared/connect-mapper.js';

@Injectable()
export class RejectRequestCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(id: string): Promise<ConnectRequestView> {
    const orgId = currentOrgId();
    const request = await this.db.connectRequest.findFirst({ where: { id } });
    if (!request) throw notFound('Incoming connection request not found');
    if (request.direction !== 'incoming' || request.status !== 'pending_approval') {
      throw conflict('REQUEST_NOT_REJECTABLE', 'Only pending incoming requests can be rejected');
    }

    const updated = await this.db.connectRequest.update({
      where: { id: request.id },
      data: {
        status: 'rejected',
        pendingSecretSealed: null,
        respondedAt: new Date(),
      },
    });

    await this.recorder.record({
      orgId,
      peerInstallationId: request.peerInstallationId,
      peerName: request.peerDisplayName,
      kind: 'request_rejected',
      detail: `Rejected connection request from ${request.peerDisplayName}`,
      eventName: 'connect.request_rejected',
      eventPayload: {
        requestId: request.id,
        peerInstallationId: request.peerInstallationId,
        peerName: request.peerDisplayName,
      },
    });

    return toRequestView(updated);
  }
}
