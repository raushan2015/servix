// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectProbeResult, ConnectRequestStatus, ConnectTrustStatus } from '@servix/types';
import type { ProbePeerInput } from '@servix/validation';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { problem } from '../../../core/errors/problem.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { PeerClientService } from '../shared/peer-client.service.js';

@Injectable()
export class ProbePeerCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
  ) {}

  async execute(input: ProbePeerInput): Promise<ConnectProbeResult> {
    const identity = await this.identityService.ensureIdentity(currentOrgId());
    const { address, peer } = await this.peerClient.probeAndVerifyPeer(input.address, input.port);

    if (peer.installationId === identity.installationId) {
      throw problem(400, 'SELF_CONNECTION_NOT_ALLOWED', 'This address points to the current Servix installation');
    }

    const [existingPeer, existingReq] = await Promise.all([
      this.db.connectPeer.findFirst({
        where: { peerInstallationId: peer.installationId },
        select: { id: true, trustStatus: true },
      }),
      this.db.connectRequest.findFirst({
        where: {
          peerInstallationId: peer.installationId,
          status: { in: ['connecting', 'pending_approval'] },
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true },
      }),
    ]);

    return {
      reachable: true,
      address,
      peer,
      identityVerified: true,
      existingPeerId: existingPeer?.id ?? null,
      existingTrustStatus: (existingPeer?.trustStatus as ConnectTrustStatus | null) ?? null,
      existingRequestId: existingReq?.id ?? null,
      existingRequestStatus: (existingReq?.status as ConnectRequestStatus | null) ?? null,
    };
  }
}
