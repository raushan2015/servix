// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ContainerDetail } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/containers/:id — inspector (env values never included). */
@Injectable()
export class GetContainerQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(id: string): Promise<ContainerDetail> {
    return this.agent.get<ContainerDetail>(`/v1/docker/container?id=${encodeURIComponent(id)}`);
  }
}
