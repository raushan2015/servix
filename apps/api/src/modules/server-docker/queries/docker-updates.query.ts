// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { DockerUpdates } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/updates — when the containers' images were last checked for newer ones, and how many have one. */
@Injectable()
export class DockerUpdatesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<DockerUpdates> {
    return this.agent.get<DockerUpdates>('/v1/docker/updates');
  }
}
