// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConnectIdentityView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';

@Injectable()
export class GetIdentityQuery {
  constructor(private readonly identityService: ConnectIdentityService) {}

  async run(): Promise<ConnectIdentityView> {
    const identity = await this.identityService.ensureIdentity(currentOrgId());
    return this.identityService.toView(identity);
  }
}
