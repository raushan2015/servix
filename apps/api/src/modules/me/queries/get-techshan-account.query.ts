// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { can } from '@servix/permissions';
import type { TechshanAccountStatus } from '@servix/types';
import { currentContext } from '../../../core/context/request-context.js';
import { TechshanLinkService } from '../shared/techshan-link.service.js';

/** GET /me/techshan-account — whether this Servix panel is linked to a techshan.app account. */
@Injectable()
export class GetTechshanAccountQuery {
  constructor(private readonly techshan: TechshanLinkService) {}

  run(): Promise<TechshanAccountStatus> {
    const ctx = currentContext();
    const canManage = !!ctx.role && can(ctx.role, 'server:manage', { hostOwner: ctx.hostOwner === true });
    return this.techshan.status(canManage);
  }
}
