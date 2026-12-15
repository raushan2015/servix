// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmNicSource } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/nic-sources — networks and bridges a VM's network card can use. */
@Injectable()
export class ListVmNicSourcesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<VmNicSource[]> {
    return this.agent.get<VmNicSource[]>(`/v1/vms/nics/sources`);
  }
}
