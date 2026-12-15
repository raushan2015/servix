// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { StackItem } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/stacks — compose projects on the host. */
@Injectable()
export class ListStacksQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<StackItem[]> {
    return this.agent.get<StackItem[]>(`/v1/docker/stacks`);
  }
}
