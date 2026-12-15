// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ProcessList } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/processes — every process with CPU and memory use. */
@Injectable()
export class ListProcessesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<ProcessList> {
    return this.agent.get<ProcessList>('/v1/procs', 30_000);
  }
}
