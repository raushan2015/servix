// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmDetail } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

const q = encodeURIComponent;

/** GET /server/vms/:name — detail with 30 min of metrics. */
@Injectable()
export class GetVmQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string): Promise<VmDetail> {
    return this.agent.get<VmDetail>(`/v1/vms/detail?name=${q(name)}`);
  }
}
