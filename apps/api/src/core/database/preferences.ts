// Author: RAUSHAN KUMAR CHAUDHARY
import type { PrismaService } from './prisma.service.js';

/**
 * User.preferences is one JSON object several things write into at the same time: the person's own choices, the
 * Telegram bot they connected, and — every few seconds — how far that bot's chat was read. Each write here
 * changes its own part in one statement, so none of them puts back an older copy of somebody else's part.
 */

/** Sets these keys of the preferences; every other key stays as it is. */
export const mergePreferences = (prisma: PrismaService, userId: string, part: object) =>
  prisma.$executeRaw`UPDATE "user" SET "preferences" = coalesce("preferences", '{}'::jsonb) || ${JSON.stringify(part)}::jsonb, "updatedAt" = now() WHERE "id" = ${userId}`;

/** Takes one key out of the preferences. */
export const dropPreference = (prisma: PrismaService, userId: string, key: string) =>
  prisma.$executeRaw`UPDATE "user" SET "preferences" = coalesce("preferences", '{}'::jsonb) - ${key}, "updatedAt" = now() WHERE "id" = ${userId}`;

/** How far the person's Telegram chat was read — written only while the same bot is still connected. */
export const rememberTelegramOffset = (prisma: PrismaService, userId: string, token: string, offset: number) =>
  prisma.$executeRaw`UPDATE "user" SET "preferences" = jsonb_set("preferences", '{telegram,offset}', to_jsonb(${offset}::bigint)) WHERE "id" = ${userId} AND "preferences"->'telegram'->>'token' = ${token}`;
