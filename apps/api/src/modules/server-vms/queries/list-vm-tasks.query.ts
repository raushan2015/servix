// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmTask } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/tasks — running/finished ISO downloads and VM creations. */
@Injectable()
export class ListVmTasksQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<VmTask[]> {
    return this.agent.get<VmTask[]>(`/v1/vms/tasks`);
  }
}
