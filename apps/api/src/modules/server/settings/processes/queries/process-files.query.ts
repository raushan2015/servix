// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ProcessOpenFile } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/processes/:pid/files — open file descriptors. */
@Injectable()
export class ProcessFilesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(pid: number): Promise<ProcessOpenFile[]> {
    return this.agent.get<ProcessOpenFile[]>(`/v1/procs/files?pid=${pid}`, 30_000);
  }
}
