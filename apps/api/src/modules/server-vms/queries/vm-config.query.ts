// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmConfig } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/:name/config — Edit VM: the saved definition in the shape of the Create VM form. */
@Injectable()
export class VmConfigQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string): Promise<VmConfig> {
    return this.agent.get<VmConfig>(`/v1/vms/config?name=${encodeURIComponent(name)}`);
  }
}
