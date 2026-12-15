// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Auth } from '@servix/auth';
import type { Request } from 'express';
import { currentContext } from '../context/request-context.js';
import { PrismaService } from '../database/prisma.service.js';
import { problem } from '../errors/problem.js';
import { AUTH, IS_PUBLIC } from './auth.constants.js';
import { resolvePrincipal } from './principal.js';

/**
 * Authenticates a session cookie (web app) or `Authorization: Bearer tsk_…`
 * API key, resolves the membership → organization + role, and fills the
 * request context. Unscoped PrismaService is correct here: no org yet.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    @Inject(AUTH) private readonly auth: Auth,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const principal = await resolvePrincipal(req, this.auth, this.prisma);
    if (!principal) throw problem(401, 'UNAUTHENTICATED', 'Sign in to continue');
    // A key that only looks changes nothing: every request that is not a read is refused before it reaches a route.
    if (principal.readOnlyKey && req.method !== 'GET' && req.method !== 'HEAD') throw problem(403, 'API_KEY_READ_ONLY', 'This API key only reads. Make a key with full access for this.');

    // Multi-org switching comes later; the first membership is the active organization.
    const member = await this.prisma.member.findFirst({
      where: { userId: principal.userId },
      orderBy: { createdAt: 'asc' },
      include: { organization: { select: { timezone: true, hostOwner: true } } },
    });
    if (!member) throw problem(403, 'NO_ORGANIZATION', 'Your account is not a member of any organization');

    Object.assign(currentContext(), {
      ...principal,
      organizationId: member.organizationId,
      timezone: member.organization.timezone,
      role: member.role,
      areas: member.areas,
      hostOwner: member.organization.hostOwner,
    });
    return true;
  }
}
