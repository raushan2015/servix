// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ResourceManagerView } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

@Injectable()
export class ResourceManagerQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<ResourceManagerView> {
    return this.agent.get<ResourceManagerView>('/v1/resource-manager');
  }
}
