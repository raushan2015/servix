// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { TechshanConnectUrl } from '@servix/types';
import { TechshanLinkService } from '../shared/techshan-link.service.js';

/** POST /me/techshan-account/connect — start linking this Servix panel to a techshan.app account. */
@Injectable()
export class ConnectTechshanAccountCommand {
  constructor(private readonly techshan: TechshanLinkService) {}

  execute(input: { panelUrl?: string; returnOrigin?: string }): Promise<TechshanConnectUrl> {
    return this.techshan.startConnect(input);
  }
}
