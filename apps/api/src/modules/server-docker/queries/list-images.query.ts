// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ImageItem } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/docker/images */
@Injectable()
export class ListImagesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<ImageItem[]> {
    return this.agent.get<ImageItem[]>(`/v1/docker/images`, 60_000);
  }
}
