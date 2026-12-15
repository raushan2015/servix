// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConfigDirEntry } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/config-files/list — a folder under /etc. */
@Injectable()
export class ConfigDirQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(path: string): Promise<ConfigDirEntry[]> {
    return this.agent.get<ConfigDirEntry[]>(`/v1/config-files/list?path=${encodeURIComponent(path)}`, 30_000);
  }
}
