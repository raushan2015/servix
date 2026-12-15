// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmCreateOptions } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/create-options — processors, firmware and devices this server offers a new VM. */
@Injectable()
export class VmCreateOptionsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<VmCreateOptions> {
    return this.agent.get<VmCreateOptions>(`/v1/vms/create-options`);
  }
}
