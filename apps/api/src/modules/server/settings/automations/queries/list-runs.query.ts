// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { AutomationRunsPage } from '@servix/types';
import type { listRunsQuerySchema } from '@servix/validation';
import type { z } from 'zod';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/automations/runs & GET /server/automations/:id/runs — paginated execution history. */
@Injectable()
export class ListRunsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(q: z.infer<typeof listRunsQuerySchema>, automationId?: string): Promise<AutomationRunsPage> {
    const params = new URLSearchParams();
    const id = automationId ?? q.automationId;
    if (id) params.set('automationId', id);
    if (q.status) params.set('status', q.status);
    params.set('limit', String(q.limit));
    if (q.cursor) params.set('cursor', q.cursor);
    return this.agent.get<AutomationRunsPage>(`/v1/automations/runs?${params.toString()}`);
  }
}
