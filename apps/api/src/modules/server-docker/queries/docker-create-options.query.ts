// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { DockerCreateOptions } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/create-options — the graphics cards and devices this server can give a container. */
@Injectable()
export class DockerCreateOptionsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<DockerCreateOptions> {
    return this.agent.get<DockerCreateOptions>(`/v1/docker/create-options`);
  }
}
