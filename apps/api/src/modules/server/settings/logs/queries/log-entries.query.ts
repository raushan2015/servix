// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { LogQueryResult } from '@servix/types';
import type { logEntriesQuery } from '@servix/validation';
import type { z } from 'zod';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/logs/entries — entries of one source, filtered. */
@Injectable()
export class LogEntriesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(q: z.infer<typeof logEntriesQuery>): Promise<LogQueryResult> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '') qs.set(k, String(v));
    return this.agent.get<LogQueryResult>(`/v1/logs/entries?${qs}`, 90_000);
  }
}
