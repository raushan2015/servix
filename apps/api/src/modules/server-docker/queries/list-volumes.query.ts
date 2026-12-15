// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VolumeItem } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/volumes */
@Injectable()
export class ListVolumesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<VolumeItem[]> {
    return this.agent.get<VolumeItem[]>(`/v1/docker/volumes`, 60_000);
  }
}
