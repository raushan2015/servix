// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { StackTemplate } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/templates — deployable stacks. */
@Injectable()
export class ListStackTemplatesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<StackTemplate[]> {
    return this.agent.get<StackTemplate[]>(`/v1/docker/templates`);
  }
}
