// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import { AREAS, isAdministrator, type Role } from '@servix/permissions';
import type { MemberRow } from '@servix/types';
import { currentContext } from '../../../core/context/request-context.js';
import type { TenantDb } from '../../../core/database/tenant-db.js';
import { notFound, problem } from '../../../core/errors/problem.js';

const known = (areas: readonly string[]) => areas.filter((a) => (AREAS as readonly string[]).includes(a));

/** What is kept for a role: an administrator opens everything, so nothing is listed for one. */
export const areasFor = (role: Role, areas: readonly string[]): string[] => (isAdministrator(role) ? [] : [...new Set(known(areas))]);

export const memberInclude = { user: { select: { id: true, name: true, email: true, image: true, lastLoginAt: true } } } as const;

export function toMemberRow(m: { id: string; role: Role; areas: string[]; title: string | null; createdAt: Date; user: { id: string; name: string; email: string; image: string | null; lastLoginAt: Date | null } }): MemberRow {
  return {
    id: m.id,
    userId: m.user.id,
    name: m.user.name,
    email: m.user.email,
    image: m.user.image,
    role: m.role,
    areas: isAdministrator(m.role) ? [...AREAS] : known(m.areas),
    title: m.title,
    lastLoginAt: m.user.lastLoginAt?.toISOString() ?? null,
    joinedAt: m.createdAt.toISOString(),
  };
}

/** Administrators are the owner's to add, change and remove; an administrator looks after operators and viewers. */
export function assertMayGive(role: Role) {
  if (role === 'admin' && currentContext().role !== 'owner') throw problem(403, 'OWNER_ONLY', 'Only the main administrator can add or change another administrator.');
}

/**
 * A person of this server someone else may change: not the main administrator (the first account stays what it
 * is), not oneself (nobody locks themselves out, or gives themselves more), and an administrator only by the owner.
 */
export async function requireMemberToChange(db: TenantDb, id: string) {
  const member = await db.member.findFirst({ where: { id }, include: memberInclude });
  if (!member) throw notFound('Person');
  if (member.role === 'owner') throw problem(403, 'OWNER_FIXED', 'The main administrator cannot be changed or removed here.');
  if (member.userId === currentContext().userId) throw problem(403, 'NOT_YOURSELF', 'You cannot change or remove your own account here.');
  assertMayGive(member.role);
  return member;
}

/** A first password to hand over: letters, numbers and a symbol, as every password here needs. */
export const temporaryPassword = () => `${randomBytes(9).toString('base64url').replace(/[-_]/g, 'x')}-${randomBytes(2).readUInt16BE() % 90 + 10}a!`;
