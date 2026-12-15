// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileStat } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { q } from '../shared/sensitive.js';

/** GET /server/files/stat?path= — details panel (owner, permissions). */
@Injectable()
export class FileStatQuery {
  constructor(private readonly agent: HostAgentClient) {}

  async run(path: string): Promise<FileStat> {
    return this.agent.get<FileStat>(`/v1/files/stat?path=${q(path)}`);
  }
}
