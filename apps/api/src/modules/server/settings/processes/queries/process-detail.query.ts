// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ProcessDetail } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/processes/:pid — one process with its unit, executable and open-file count. */
@Injectable()
export class ProcessDetailQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(pid: number): Promise<ProcessDetail> {
    return this.agent.get<ProcessDetail>(`/v1/procs/detail?pid=${pid}`, 30_000);
  }
}
