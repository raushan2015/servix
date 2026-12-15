// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/tasks/:id — progress and log of a long host command. */
@Injectable()
export class HostTaskQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(id: string): Promise<HostTask> {
    return this.agent.get<HostTask>(`/v1/tasks?id=${id}`, 15_000);
  }
}
