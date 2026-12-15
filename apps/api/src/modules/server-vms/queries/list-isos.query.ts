// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmIso } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/isos — .iso volumes in the pools. */
@Injectable()
export class ListIsosQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<VmIso[]> {
    return this.agent.get<VmIso[]>(`/v1/vms/isos`);
  }
}
