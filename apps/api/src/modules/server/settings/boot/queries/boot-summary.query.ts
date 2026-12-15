// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { BootSummary } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/boot — boot mode, default entry, boot partition and installed kernels. */
@Injectable()
export class BootSummaryQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<BootSummary> {
    return this.agent.get<BootSummary>('/v1/boot/summary', 30_000);
  }
}
