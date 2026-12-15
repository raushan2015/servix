// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { AutomationLogChunk } from '@servix/types';
import type { runLogQuerySchema } from '@servix/validation';
import type { z } from 'zod';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/automations/runs/:runId/log — cursor-based incremental log output. */
@Injectable()
export class GetRunLogQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(runId: string, q: z.infer<typeof runLogQuerySchema>): Promise<AutomationLogChunk> {
    const params = new URLSearchParams({
      runId,
      offset: String(q.offset),
      limit: String(q.limit),
    });
    if (q.automationId) params.set('automationId', q.automationId);
    return this.agent.get<AutomationLogChunk>(`/v1/automations/log?${params.toString()}`);
  }
}
