// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { StorageInfo } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { q } from '../shared/sensitive.js';

/** GET /server/files/storage?path= — the filesystem holding a folder. */
@Injectable()
export class FileStorageQuery {
  constructor(private readonly agent: HostAgentClient) {}

  async run(path: string): Promise<StorageInfo> {
    return this.agent.get<StorageInfo>(`/v1/files/storage?path=${q(path)}`);
  }
}
