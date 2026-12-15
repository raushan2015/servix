// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { AREAS, isAdministrator, permissionsFor } from '@servix/permissions';
import type { Me, MePreferences } from '@servix/types';
import { currentContext } from '../../../core/context/request-context.js';
import { GENERAL_DEFAULTS } from '../../settings/queries/get-general-settings.query.js';
import { PrismaService } from '../../../core/database/prisma.service.js';

/**
 * The signed-in user as the web app sees it. User rows are global (not tenant
 * models), so the unscoped client is used, always filtered by the caller's id.
 */
/** Preferences as the browser gets them: the Telegram bot's token stays on the server. */
function publicPreferences(stored: unknown): MePreferences {
  const { telegram, ...rest } = (stored ?? {}) as MePreferences & { telegram?: { chatId?: string; bot?: string | null } };
  return { ...rest, ...(telegram?.chatId && { telegram: { chatId: telegram.chatId, bot: telegram.bot ?? null } }) };
}

@Injectable()
export class MeReadModel {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<Me> {
    const ctx = currentContext();
    const userId = ctx.userId!;
    const organizationId = ctx.organizationId!;
    const [user, org, member, credential, general] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId } }),
      this.prisma.member.findUniqueOrThrow({ where: { organizationId_userId: { organizationId, userId } } }),
      this.prisma.account.findFirst({ where: { userId, providerId: 'credential' }, select: { updatedAt: true } }),
      this.prisma.setting.findUnique({ where: { organizationId_key: { organizationId, key: 'general' } }, select: { value: true } }),
    ]);
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
        title: member.title ?? user.title,
        phone: user.phone,
        location: user.location,
        timezone: user.timezone,
        language: user.language,
        bio: user.bio,
        responsibilities: user.responsibilities,
        skills: user.skills,
        website: user.website,
        linkedin: user.linkedin,
        github: user.github,
        twoFactorEnabled: user.twoFactorEnabled,
        lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
        passwordChangedAt: credential?.updatedAt.toISOString() ?? null,
        createdAt: user.createdAt.toISOString(),
        preferences: publicPreferences(user.preferences),
      },
      organization: {
        id: org.id,
        name: org.name,
        tagline: org.kind === 'company' ? org.tagline : null,
        kind: org.kind,
        language: ((general?.value ?? {}) as { language?: string }).language ?? GENERAL_DEFAULTS.language,
      },
      role: ctx.role!,
      permissions: permissionsFor(ctx.role!, { hostOwner: ctx.hostOwner === true }),
      areas: ctx.hostOwner !== true ? [] : isAdministrator(ctx.role!) ? [...AREAS] : (ctx.areas ?? []).filter((a) => (AREAS as readonly string[]).includes(a)),
    };
  }
}
