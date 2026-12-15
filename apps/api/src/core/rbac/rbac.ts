// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { areaOfPath, can, HOST_PERMISSIONS, opens, type Permission } from '@servix/permissions';
import type { Request } from 'express';
import { RequestContextStore } from '../context/request-context.js';
import { problem } from '../errors/problem.js';

export const PERMISSION = 'requiredPermission';

/** Route-level permission check (roles → permissions in @servix/permissions). */
export const RequirePermission = (permission: Permission) => SetMetadata(PERMISSION, permission);

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Permission | undefined>(PERMISSION, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;
    const ctx = RequestContextStore.get();
    if (!ctx?.role || !can(ctx.role, required, { hostOwner: ctx.hostOwner === true })) {
      throw problem(403, 'FORBIDDEN', `Your role does not allow this action (${required})`);
    }
    // A key that only looks reads what a viewer reads: not what an administrator's permission guards (files' contents, settings, people, or automation logs/mutations).
    if (ctx.readOnlyKey && (required.endsWith(':manage') || (required.startsWith('automation:') && required !== 'automation:read'))) {
      throw problem(403, 'API_KEY_READ_ONLY', 'This API key only reads, and this needs full access. Make a key with full access for it.');
    }
    // An operator or a viewer opens the parts of My Server the administrator gave them, and no others.
    if (HOST_PERMISSIONS.includes(required)) {
      const area = areaOfPath(context.switchToHttp().getRequest<Request>().path.replace(/^\/api\/v1/, ''));
      if (area && !opens(ctx.role, ctx.areas ?? [], area)) throw problem(403, 'AREA_NOT_ALLOWED', 'This part of the server was not given to your account. Ask the administrator.');
    }
    return true;
  }
}
