// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmSummary } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/summary — header tiles, host usage and whether libvirt is available. */
@Injectable()
export class VmSummaryQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<VmSummary> {
    return this.agent.get<VmSummary>(`/v1/vms/summary`);
  }
}
