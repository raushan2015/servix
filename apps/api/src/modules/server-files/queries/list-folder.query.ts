// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileEntry } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { q } from '../shared/sensitive.js';

/** GET /server/files/list?path= */
@Injectable()
export class ListFolderQuery {
  constructor(private readonly agent: HostAgentClient) {}

  async run(path: string): Promise<FileEntry[]> {
    return this.agent.get<FileEntry[]>(`/v1/files/list?path=${q(path)}`);
  }
}
