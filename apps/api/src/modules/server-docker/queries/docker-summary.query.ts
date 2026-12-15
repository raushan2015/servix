// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { DockerSummary } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/summary — header tiles and engine card. */
@Injectable()
export class DockerSummaryQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<DockerSummary> {
    return this.agent.get<DockerSummary>(`/v1/docker/summary`, 60_000);
  }
}
