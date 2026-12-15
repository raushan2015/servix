// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { enabledSocialProviders } from '@servix/auth';
import type { PanelInfo } from '@servix/types';
import { APP_VERSION } from '../../../core/app-version.js';
import { PrismaService } from '../../../core/database/prisma.service.js';

/** GET /panel — what this panel is, for an app about to sign in here. Nothing in it is private: the Login page shows it too. */
@Injectable()
export class GetPanelInfoQuery {
  constructor(private readonly prisma: PrismaService) {}

  async run(): Promise<PanelInfo> {
    return {
      product: 'servix',
      version: APP_VERSION,
      firstRun: (await this.prisma.organization.count()) === 0,
      sso: enabledSocialProviders(),
    };
  }
}
