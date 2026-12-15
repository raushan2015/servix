// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/containers/:id/logs — last lines with timestamps. */
@Injectable()
export class ContainerLogsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(id: string, tail: number): Promise<{ logs: string }> {
    return this.agent.get<{ logs: string }>(`/v1/docker/container/logs?id=${encodeURIComponent(id)}&tail=${tail}`);
  }
}
