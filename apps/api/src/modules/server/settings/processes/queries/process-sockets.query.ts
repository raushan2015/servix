// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ProcessSocket } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/processes/:pid/sockets — network sockets the process holds. */
@Injectable()
export class ProcessSocketsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(pid: number): Promise<ProcessSocket[]> {
    return this.agent.get<ProcessSocket[]>(`/v1/procs/sockets?pid=${pid}`, 30_000);
  }
}
