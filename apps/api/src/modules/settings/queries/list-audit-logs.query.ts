// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AuditLogRow } from '@servix/types';
import { pageQuerySchema } from '@servix/validation';
import { z } from 'zod';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { cursorArgs, toPage } from '../../../core/http/pagination.js';

export const auditQuerySchema = pageQuerySchema.extend({ action: z.string().max(60).optional() });
export type AuditQuery = z.infer<typeof auditQuerySchema>;

/** GET /settings/audit-logs — security-relevant events, newest first. */
@Injectable()
export class ListAuditLogsQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
  ) {}

  async run(q: AuditQuery) {
    const rows = await this.db.auditLog.findMany({
      where: q.action ? { action: { startsWith: q.action } } : undefined,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      ...cursorArgs(q.cursor),
    });
    // Users are global rows; resolve names for this page only.
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.flatMap((r) => (r.actorUserId ? [r.actorUserId] : [])) } }, select: { id: true, name: true } });
    const page = toPage(rows, q.limit);
    return {
      ...page,
      data: page.data.map(
        (r): AuditLogRow => ({
          id: r.id,
          action: r.action,
          actor: users.find((u) => u.id === r.actorUserId)?.name ?? (r.actorUserId ? 'Deleted user' : 'System'),
          ipAddress: r.ipAddress,
          metadata: (r.metadata ?? null) as Record<string, unknown> | null,
          createdAt: r.createdAt.toISOString(),
        }),
      ),
    };
  }
}
