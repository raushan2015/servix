// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmNetwork } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/networks — libvirt virtual networks. */
@Injectable()
export class ListVmNetworksQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<VmNetwork[]> {
    return this.agent.get<VmNetwork[]>(`/v1/vms/networks`);
  }
}
