// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileVersion } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { q } from '../shared/sensitive.js';

/** GET /server/files/versions?path= — copies kept before overwrite/delete. */
@Injectable()
export class ListVersionsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  async run(path: string): Promise<FileVersion[]> {
    return this.agent.get<FileVersion[]>(`/v1/files/versions?path=${q(path)}`);
  }
}
