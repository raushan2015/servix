// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { Auth } from '@servix/auth';
import type { RegisterInput } from '@servix/validation';
import { AUTH } from '../../../core/auth/auth.constants.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { conflict, problem } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';

/** The account and workspace a registration made; the session comes as a cookie. */
export interface RegisterResult {
  user: { id: string; name: string; email: string };
  organization: { id: string; name: string };
}

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'workspace';

/**
 * Register page: account (Better Auth) + workspace (a personal one unless a company is named) in one step.
 * Runs before any organization exists, so it uses the unscoped PrismaService deliberately.
 */
@Injectable()
export class RegisterCompanyCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
    @Inject(AUTH) private readonly auth: Auth,
  ) {}

  async execute(input: RegisterInput): Promise<{ cookies: string[]; body: RegisterResult }> {
    // Only a new install registers: once the server has its owner, people are added by the administrator.
    if ((await this.prisma.organization.count()) > 0) throw registrationClosed();
    const email = input.admin.email.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
    }

    const { headers, response } = await this.auth.api.signUpEmail({
      body: { name: input.admin.fullName, email, password: input.admin.password },
      returnHeaders: true,
    });
    const userId = response.user.id;

    try {
      // The Register page asks for the administrator only; the workspace takes their name until it is renamed in Settings.
      const name = input.company.name || `${input.admin.fullName.split(/\s+/)[0]}'s Workspace`;
      let slug = slugify(name);
      if (await this.prisma.organization.findUnique({ where: { slug } })) {
        slug = `${slug}-${Math.random().toString(36).slice(2, 7)}`;
      }
      const org = await this.prisma.$transaction(async (tx) => {
        // One registration at a time: two that arrive together must not both find the server without an owner.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(7426001)`;
        if ((await tx.organization.count()) > 0) throw registrationClosed();
        const org = await tx.organization.create({
          data: {
            name,
            slug,
            // On their own unless a company was named.
            kind: input.company.name ? 'company' : 'personal',
            // A new install has no organization yet: the one registered owns this server.
            hostOwner: true,
            industry: input.company.industry || null,
            size: input.company.size ?? null,
            country: input.company.country || null,
            website: input.company.website || null,
            phone: input.company.phone || null,
            timezone: input.company.timezone || 'UTC',
            members: { create: { userId, role: 'owner', title: 'Administrator' } },
            settings: {
              create: [{ key: 'marketing.productUpdates', value: input.consent.productUpdates }],
            },
          },
        });
        return org;
      });

      this.bus.emit('organization.created', { orgId: org.id, actor: { type: 'user', id: userId, name: response.user.name }, name: org.name });
      return {
        cookies: headers.getSetCookie(),
        body: { user: { id: userId, name: response.user.name, email }, organization: { id: org.id, name: org.name } },
      };
    } catch (err) {
      await this.prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
      throw err;
    }
  }
}

const registrationClosed = () => problem(403, 'REGISTRATION_CLOSED', 'This server already has its administrator. Ask them for an account.');
