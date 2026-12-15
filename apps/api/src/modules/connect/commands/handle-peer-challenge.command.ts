// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConnectChallengeResponse } from '@servix/types';
import type { PeerChallengeInput } from '@servix/validation';
import { problem } from '../../../core/errors/problem.js';
import { signEd25519 } from '../shared/connect-crypto.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';

const MAX_SKEW_MS = 120_000;

@Injectable()
export class HandlePeerChallengeCommand {
  constructor(private readonly identityService: ConnectIdentityService) {}

  async execute(input: PeerChallengeInput): Promise<ConnectChallengeResponse> {
    const tsMs = Date.parse(input.timestamp);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > MAX_SKEW_MS) {
      throw problem(400, 'CHALLENGE_TIMESTAMP_INVALID', 'Challenge timestamp is outside the allowed window');
    }

    const identity = await this.identityService.getHostIdentity();
    if (!identity) {
      throw problem(503, 'CONNECT_NOT_INITIALIZED', 'Servix Connect is not initialized on this installation');
    }

    const timestamp = new Date().toISOString();
    const challengeMsg = `servix-challenge-v1:${input.nonce}:${identity.installationId}:${identity.kxPublicKey}:${timestamp}`;
    const signature = signEd25519(this.identityService.unsealPrivateKey(identity), challengeMsg);

    return {
      nonce: input.nonce,
      timestamp,
      installationId: identity.installationId,
      kxPublicKey: identity.kxPublicKey,
      fingerprint: identity.fingerprint,
      signature,
    };
  }
}
