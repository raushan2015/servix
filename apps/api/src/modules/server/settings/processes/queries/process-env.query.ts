// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ProcessEnvVar } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/processes/:pid/env — environment (secret-looking values hidden). */
@Injectable()
export class ProcessEnvQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(pid: number): Promise<ProcessEnvVar[]> {
    return this.agent.get<ProcessEnvVar[]>(`/v1/procs/env?pid=${pid}`, 30_000);
  }
}
