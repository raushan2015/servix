// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationsOverview, AutomationSummary } from '@servix/types';
import type { listAutomationsQuerySchema } from '@servix/validation';
import type { z } from 'zod';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';
import { draftOnlySummary } from '../shared/automation-access.js';

/** GET /server/automations — list published automations merged with unpublished drafts. */
@Injectable()
export class ListAutomationsQuery {
  constructor(
    private readonly agent: HostAgentClient,
    @Inject(TENANT_DB) private readonly db: TenantDb,
  ) {}

  async run(q: z.infer<typeof listAutomationsQuerySchema>): Promise<AutomationsOverview> {
    const [hostOverview, drafts] = await Promise.all([
      this.agent.get<AutomationsOverview>('/v1/automations'),
      this.db.automationDraft.findMany(),
    ]);

    const draftById = new Map(drafts.map((d) => [d.automationId, d]));
    const merged: AutomationSummary[] = hostOverview.automations.map((a) => {
      const d = draftById.get(a.id);
      if (!d) return a;
      draftById.delete(a.id);
      return { ...a, hasDraftChanges: true, updatedAt: d.updatedAt.toISOString() > a.updatedAt ? d.updatedAt.toISOString() : a.updatedAt };
    });

    for (const d of draftById.values()) {
      merged.push(draftOnlySummary(d));
    }

    let filtered = merged;
    if (q.search) {
      const needle = q.search.toLowerCase();
      filtered = filtered.filter(
        (a) =>
          a.name.toLowerCase().includes(needle) ||
          a.description.toLowerCase().includes(needle) ||
          a.tags.some((t) => t.toLowerCase().includes(needle)),
      );
    }
    if (q.category) filtered = filtered.filter((a) => a.category === q.category);
    if (q.language) filtered = filtered.filter((a) => a.language === q.language);
    if (q.state && q.state !== 'all') {
      if (q.state === 'running') filtered = filtered.filter((a) => a.runningCount > 0);
      else if (q.state === 'failed') {
        filtered = filtered.filter(
          (a) => a.lastRun?.status === 'failed' || a.lastRun?.status === 'timed_out' || a.lastRun?.status === 'interrupted',
        );
      } else {
        filtered = filtered.filter((a) => a.state === q.state);
      }
    }

    filtered.sort((a, b) => {
      if (q.sort === 'updated') return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      if (q.sort === 'last_run') return Date.parse(b.lastRun?.startedAt ?? '') - Date.parse(a.lastRun?.startedAt ?? '');
      if (q.sort === 'next_run') {
        const ax = a.nextRun ? Date.parse(a.nextRun) : Number.MAX_SAFE_INTEGER;
        const bx = b.nextRun ? Date.parse(b.nextRun) : Number.MAX_SAFE_INTEGER;
        return ax - bx;
      }
      return a.name.localeCompare(b.name);
    });

    return {
      ...hostOverview,
      automations: filtered,
      totalCount: merged.length,
      activeCount: merged.filter((a) => a.enabled).length,
    };
  }
}
