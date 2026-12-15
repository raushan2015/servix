// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ContainerItem } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/containers — all containers with live CPU/memory. */
@Injectable()
export class ListContainersQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<ContainerItem[]> {
    return this.agent.get<ContainerItem[]>(`/v1/docker/containers`);
  }
}
