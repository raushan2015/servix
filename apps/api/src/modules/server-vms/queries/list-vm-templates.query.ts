// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmTemplate } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/templates — Create New VM › From Template. */
@Injectable()
export class ListVmTemplatesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<VmTemplate[]> {
    return this.agent.get<VmTemplate[]>(`/v1/vms/templates`);
  }
}
