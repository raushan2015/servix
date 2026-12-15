// Author: RAUSHAN KUMAR CHAUDHARY
import { currentContext } from '../../../core/context/request-context.js';
import type { TenantDb } from '../../../core/database/tenant-db.js';
import { notFound } from '../../../core/errors/problem.js';

/** A chat of the caller: conversations are private to the person who holds them. */
export async function requireMyChat(db: TenantDb, id: string) {
  const chat = await db.chat.findFirst({ where: { id, userId: currentContext().userId!, archivedAt: null } });
  if (!chat) throw notFound('Chat');
  return chat;
}
