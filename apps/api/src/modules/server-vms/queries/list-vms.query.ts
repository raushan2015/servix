// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmItem } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms — all VMs with live CPU/memory. */
@Injectable()
export class ListVmsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<VmItem[]> {
    return this.agent.get<VmItem[]>(`/v1/vms/list`);
  }
}
