// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbSummary } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb — service state and totals. */
@Injectable()
export class SmbSummaryQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<SmbSummary> {
    return this.agent.get<SmbSummary>('/v1/smb/summary', 60_000);
  }
}
