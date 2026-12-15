// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { TechshanLinkService } from '../shared/techshan-link.service.js';

/** DELETE /me/techshan-account — unlink this Servix panel from techshan.app. */
@Injectable()
export class DisconnectTechshanAccountCommand {
  constructor(private readonly techshan: TechshanLinkService) {}

  execute(): Promise<{ ok: true }> {
    return this.techshan.disconnect();
  }
}
