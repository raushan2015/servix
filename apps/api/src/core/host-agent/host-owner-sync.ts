// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ENV, type Env } from '../../config/env.js';
import { PrismaService } from '../database/prisma.service.js';

/**
 * Exactly one organization owns the server.
 * HOST_OWNER_ORG names it by slug; at start every other organization loses
 * the flag. Unset leaves the flags as they are (seeded installs: Servix).
 */
@Injectable()
export class HostOwnerSync implements OnApplicationBootstrap {
  private readonly log = new Logger('HostOwner');

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  async onApplicationBootstrap() {
    const slug = this.env.HOST_OWNER_ORG.trim();
    if (!slug) return;
    const owner = await this.prisma.organization.findUnique({ where: { slug }, select: { id: true } });
    if (!owner) {
      this.log.warn(`HOST_OWNER_ORG="${slug}" matches no organization — no organization can reach the host`);
    }
    await this.prisma.organization.updateMany({ where: { hostOwner: true, NOT: { slug } }, data: { hostOwner: false } });
    if (owner) await this.prisma.organization.update({ where: { id: owner.id }, data: { hostOwner: true } });
  }
}
