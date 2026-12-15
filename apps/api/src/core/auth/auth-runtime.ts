// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { createAuth, type Auth } from '@servix/auth';
import { ENV, type Env } from '../../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { DomainEventBus } from '../events/domain-event-bus.js';
import { REDIS } from '../redis/redis.module.js';
import { PanelAddress } from '../server-settings/panel-address.js';
import { ServerSettings } from '../server-settings/server-settings.js';

const SIGN_IN_TRIES = 10;
const SIGN_IN_WINDOW_S = 600;

/**
 * Sign-in as it is set up right now. The panel's address and the addresses it is accepted from are
 * entered in the panel, so sign-in is built again whenever they change — nothing has to be restarted. Everything else holds the AUTH object, which always answers
 * with the current one.
 */
@Injectable()
export class AuthRuntime {
  current!: Auth;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    private readonly bus: DomainEventBus,
    private readonly settings: ServerSettings,
    private readonly address: PanelAddress,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async start(): Promise<Auth> {
    await this.settings.ready();
    this.build();
    this.settings.onChange(() => this.build());
    return new Proxy({} as Auth, {
      get: (_, key) => Reflect.get(this.current, key),
      has: (_, key) => Reflect.has(this.current, key),
    });
  }

  /**
   * A wrong password goes into the audit log of whose account it was tried on — or, when nobody has that address,
   * of the workspace that owns the server. At most 60 an hour are written: somebody guessing addresses must not be
   * able to fill the log.
   */
  private async recordFailedSignIn(email: string, ipAddress: string | null, locked: boolean) {
    const hour = `signin:fail:recorded:${Math.floor(Date.now() / 3_600_000)}`;
    const written = await this.redis.incr(hour);
    if (written === 1) await this.redis.expire(hour, 3600);
    if (written > 60) return;
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    const member = user ? await this.prisma.member.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'asc' }, select: { organizationId: true } }) : null;
    const orgId = member?.organizationId ?? (await this.prisma.organization.findFirst({ where: { hostOwner: true }, select: { id: true } }))?.id;
    if (!orgId) return;
    this.bus.emit('user.sign_in_failed', { orgId, actor: { type: 'system', id: null, name: 'System' }, email: email.slice(0, 320), userId: user?.id ?? null, ipAddress, locked });
  }

  private build() {
    const { prisma, bus } = this;
    const security = async (userId: string, event: 'security.passkey_added' | 'security.passkey_removed' | 'security.two_factor_enabled' | 'security.two_factor_disabled', extra: object) => {
      const [user, member] = await Promise.all([prisma.user.findUnique({ where: { id: userId }, select: { name: true } }), prisma.member.findFirst({ where: { userId }, orderBy: { createdAt: 'asc' } })]);
      if (member) bus.emit(event, { orgId: member.organizationId, actor: { type: 'user', id: userId, name: user?.name ?? 'User' }, userId, ...extra } as never);
    };
    // At most 10 wrong passwords per account in 10 minutes, counted here because the address a request names can be made up.
    const attempts = (email: string) => `signin:fail:${createHash('sha256').update(email).digest('hex').slice(0, 32)}`;
    const { redis } = this;
    this.current = createAuth({
      signInAttempts: {
        locked: async (email) => Number((await redis.get(attempts(email))) ?? 0) >= SIGN_IN_TRIES,
        failed: async (email, from) => {
          const k = attempts(email);
          const tries = await redis.incr(k);
          if (tries === 1) await redis.expire(k, SIGN_IN_WINDOW_S);
          await this.recordFailedSignIn(email, from.ipAddress, tries >= SIGN_IN_TRIES).catch(() => undefined);
        },
        passed: async (email) => void (await redis.del(attempts(email))),
      },
      prisma,
      secret: this.env.BETTER_AUTH_SECRET,
      baseURL: this.address.authUrl(),
      trustedOrigins: this.address.origins(),
      onSignIn: async ({ userId, ipAddress }) => {
        const user = await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
        const member = await prisma.member.findFirst({ where: { userId }, orderBy: { createdAt: 'asc' } });
        if (member) bus.emit('user.signed_in', { orgId: member.organizationId, actor: { type: 'user', id: userId, name: user.name }, userId, ipAddress: ipAddress ?? null });
      },
      onPasskeyChange: ({ userId, added, name }) => security(userId, added ? 'security.passkey_added' : 'security.passkey_removed', { name }),
      onTwoFactorChange: ({ userId, enabled }) => security(userId, enabled ? 'security.two_factor_enabled' : 'security.two_factor_disabled', {}),
    });
  }
}
