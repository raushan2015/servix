// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { pageQuerySchema } from '@servix/validation';
import { z } from 'zod';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { cursorArgs, toPage } from '../../../core/http/pagination.js';

export const activityQuerySchema = pageQuerySchema.extend({
  actorType: z.enum(['user', 'system']).optional(),
  actorId: z.uuid().optional(),
  targetType: z.string().max(30).optional(),
  targetId: z.uuid().optional(),
});
export type ActivityQuery = z.infer<typeof activityQuerySchema>;

/** GET /activity — the "Recent Activity" feed, newest first, cursor-paginated. */
@Injectable()
export class ListActivityQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(q: ActivityQuery) {
    const rows = await this.db.activity.findMany({
      where: { actorType: q.actorType, actorId: q.actorId, targetType: q.targetType, targetId: q.targetId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      ...cursorArgs(q.cursor),
      select: { id: true, actorType: true, actorId: true, actorName: true, verb: true, message: true, targetType: true, targetId: true, createdAt: true },
    });
    return toPage(rows, q.limit);
  }
}
