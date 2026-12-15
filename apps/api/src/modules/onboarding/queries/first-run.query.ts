// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../core/database/prisma.service.js';

/** GET /onboarding/status — a new install has no account yet: the web app opens on Create Account instead of Sign in. */
@Injectable()
export class FirstRunQuery {
  constructor(private readonly prisma: PrismaService) {}

  async run(): Promise<{ firstRun: boolean }> {
    return { firstRun: (await this.prisma.organization.count()) === 0 };
  }
}
