// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileEntry } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { q } from '../shared/sensitive.js';

/** GET /server/files/search?path=&q= — name search below a folder. */
@Injectable()
export class SearchFilesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  async run(path: string, term: string): Promise<FileEntry[]> {
    return this.agent.get<FileEntry[]>(`/v1/files/search?path=${q(path)}&q=${encodeURIComponent(term)}`, 60_000);
  }
}
