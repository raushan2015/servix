// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { TechshanAccountStatus } from '@servix/types';
import { TechshanLinkService } from '../shared/techshan-link.service.js';

/** POST /me/techshan-account/sync — send updated panel address and machine info to techshan.app. */
@Injectable()
export class SyncTechshanAccountCommand {
  constructor(private readonly techshan: TechshanLinkService) {}

  execute(): Promise<TechshanAccountStatus> {
    return this.techshan.syncNow(true);
  }
}
