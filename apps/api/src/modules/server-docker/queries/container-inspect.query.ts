// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/containers/:id/inspect — raw inspect, environment values masked. */
@Injectable()
export class ContainerInspectQuery {
  constructor(private readonly agent: HostAgentClient) {}

  /** Docker's own inspect document of the container. */
  run(id: string): Promise<Record<string, unknown>> {
    return this.agent.get<Record<string, unknown>>(`/v1/docker/container/inspect?id=${encodeURIComponent(id)}`);
  }
}
