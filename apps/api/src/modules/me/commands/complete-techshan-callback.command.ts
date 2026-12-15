// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { TechshanLinkService } from '../shared/techshan-link.service.js';

/** GET /me/techshan-account/callback — finish linking this Servix panel after approving on techshan.app. */
@Injectable()
export class CompleteTechshanCallbackCommand {
  constructor(private readonly techshan: TechshanLinkService) {}

  execute(code?: string, state?: string): Promise<{ redirectTo: string }> {
    return this.techshan.completeCallback(code, state);
  }
}
