// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ContainerSettings } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/containers/:id/settings — the container's settings as Create Container takes them: what Edit starts from. */
@Injectable()
export class ContainerSettingsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(id: string): Promise<ContainerSettings> {
    return this.agent.get<ContainerSettings>(`/v1/docker/container/settings?id=${encodeURIComponent(id)}`);
  }
}
