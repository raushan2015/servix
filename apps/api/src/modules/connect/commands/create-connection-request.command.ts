// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectRequestView } from '@servix/types';
import type { CreateConnectionRequestInput } from '@servix/validation';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { badRequest, conflict, problem } from '../../../core/errors/problem.js';
import { sealEnvelope, sha256Hex, signEd25519 } from '../shared/connect-crypto.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toRequestView } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';

const REQUEST_TTL_MS = 24 * 60 * 60_000;

@Injectable()
export class CreateConnectionRequestCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(input: CreateConnectionRequestInput): Promise<ConnectRequestView> {
    if (!input.pairingCode && (!input.email || !input.password)) {
      throw badRequest('CREDENTIALS_REQUIRED', 'Provide remote administrator credentials or a pairing code');
    }

    const orgId = currentOrgId();
    const userId = currentContext().userId ?? null;
    const local = await this.identityService.ensureIdentity(orgId);
    const { address, peer } = await this.peerClient.probeAndVerifyPeer(input.address, input.port);

    if (peer.installationId === local.installationId) {
      throw problem(400, 'SELF_CONNECTION_NOT_ALLOWED', 'Cannot connect a Servix installation to itself');
    }
    if (!peer.compatible) {
      throw problem(409, 'INCOMPATIBLE_PROTOCOL', `Remote server protocol ${peer.protocolVersion} is not compatible`);
    }
    if (!input.expectedFingerprint || input.expectedFingerprint.trim().toUpperCase() !== peer.fingerprint.toUpperCase()) {
      throw problem(409, 'PEER_FINGERPRINT_MISMATCH', 'Remote server identity fingerprint did not match the expected fingerprint');
    }

    const existingPeer = await this.db.connectPeer.findFirst({
      where: { peerInstallationId: peer.installationId, trustStatus: 'trusted' },
    });
    if (existingPeer) {
      throw conflict('PEER_ALREADY_CONNECTED', `${peer.displayName} is already a connected server`);
    }

    const pendingReq = await this.db.connectRequest.findFirst({
      where: {
        peerInstallationId: peer.installationId,
        direction: 'outgoing',
        status: { in: ['connecting', 'pending_approval'] },
        expiresAt: { gt: new Date() },
      },
    });
    if (pendingReq) {
      throw conflict('REQUEST_ALREADY_PENDING', `A connection request to ${peer.displayName} is already pending approval`);
    }

    const requestId = randomUUID();
    const nonce = randomBytes(20).toString('base64url');
    const timestamp = new Date().toISOString();
    const expiresAt = new Date(Date.now() + REQUEST_TTL_MS);
    const localAddress = this.identityService.advertisedAddresses()[0] ?? address;
    const localInfo = this.identityService.toPeerInfo(local);

    const secretPayload = {
      email: input.email?.trim().toLowerCase(),
      password: input.password,
      twoFactorCode: input.twoFactorCode?.trim(),
      pairingCode: input.pairingCode?.trim(),
      requestedScopes: input.requestedScopes,
      requestId,
    };

    const aad = `${local.installationId}:${peer.installationId}:${peer.fingerprint}:${nonce}:${requestId}`;
    const sealed = sealEnvelope({
      recipientKxPublicKeyB64: peer.kxPublicKey,
      nonce,
      aad,
      plaintext: JSON.stringify(secretPayload),
    });

    const sigMsg = `servix-pair-v1:${requestId}:${local.installationId}:${peer.installationId}:${nonce}:${timestamp}:${sha256Hex(sealed.encryptedPayload)}`;
    const signature = signEd25519(this.identityService.unsealPrivateKey(local), sigMsg);

    const res = await this.peerClient.requestJson<{
      requestId?: string;
      status?: string;
      expiresAt?: string;
      code?: string;
      detail?: string;
      message?: string;
    }>({
      baseUrl: address,
      method: 'POST',
      path: '/api/v1/connect/peer/pair',
      body: {
        requestId,
        requesterInstallationId: local.installationId,
        requesterDisplayName: local.displayName,
        requesterAddress: localAddress,
        requesterPublicKey: local.publicKey,
        requesterKxPublicKey: local.kxPublicKey,
        requesterFingerprint: local.fingerprint,
        requesterAppVersion: localInfo.appVersion,
        requesterProtocolVersion: localInfo.protocolVersion,
        requesterEphemeralPublicKey: sealed.ephemeralPublicKeyB64,
        nonce,
        timestamp,
        signature,
        encryptedPayload: sealed.encryptedPayload,
      },
      timeoutMs: 12_000,
    });

    if (res.status >= 400) {
      const code = res.body?.code ?? 'PEER_PAIR_REJECTED';
      const detail = res.body?.detail ?? res.body?.message ?? 'Remote server rejected the pairing request';
      if (code === 'TWO_FACTOR_REQUIRED' || code === 'PEER_AUTH_FAILED' || code === 'INVALID_PAIRING_CODE') {
        await this.recorder.record({
          orgId,
          peerInstallationId: peer.installationId,
          peerName: peer.displayName,
          kind: 'auth_failed',
          detail: `${peer.displayName}: ${detail}`,
          eventName: 'connect.auth_failed',
          eventPayload: { peerInstallationId: peer.installationId, peerName: peer.displayName, reason: detail },
        });
      }
      throw problem(res.status, code, detail);
    }

    const row = await this.db.connectRequest.create({
      data: {
        id: requestId,
        organizationId: orgId,
        direction: 'outgoing',
        peerInstallationId: peer.installationId,
        peerDisplayName: peer.displayName,
        peerAddress: address,
        peerPublicKey: peer.publicKey,
        peerKxPublicKey: peer.kxPublicKey,
        peerFingerprint: peer.fingerprint,
        peerAppVersion: peer.appVersion,
        peerProtocolVersion: peer.protocolVersion,
        verifiedAdminEmail: input.email ? input.email.trim().toLowerCase() : null,
        adminVerified: Boolean(input.email && input.password),
        requestedScopes: input.requestedScopes,
        grantedScopes: [],
        transportSecurity: peer.transportSecurity,
        status: 'pending_approval',
        remoteRequestId: res.body?.requestId ?? requestId,
        expiresAt: res.body?.expiresAt ? new Date(res.body.expiresAt) : expiresAt,
        createdByUserId: userId,
      },
    });

    await this.recorder.record({
      orgId,
      peerInstallationId: peer.installationId,
      peerName: peer.displayName,
      kind: 'request_sent',
      detail: `Sent connection request to ${peer.displayName} (${address})`,
      eventName: 'connect.request_sent',
      eventPayload: {
        requestId: row.id,
        peerInstallationId: peer.installationId,
        peerName: peer.displayName,
        peerAddress: address,
      },
    });

    return toRequestView(row);
  }
}
