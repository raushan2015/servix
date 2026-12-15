// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConnectPeerInfo } from '@servix/types';
import { problem } from '../../../core/errors/problem.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';

@Injectable()
export class GetPeerInfoQuery {
  constructor(private readonly identityService: ConnectIdentityService) {}

  async run(): Promise<ConnectPeerInfo> {
    const identity = await this.identityService.getHostIdentity();
    if (!identity) throw problem(503, 'CONNECT_NOT_INITIALIZED', 'Servix Connect is not initialized on this installation');
    return this.identityService.toPeerInfo(identity);
  }
}
