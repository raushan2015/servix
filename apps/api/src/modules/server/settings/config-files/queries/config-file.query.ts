// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConfigFile } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/config-files — one text file under /etc (secrets are never read). */
@Injectable()
export class ConfigFileQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(path: string): Promise<ConfigFile> {
    return this.agent.get<ConfigFile>(`/v1/config-files/read?path=${encodeURIComponent(path)}`, 30_000);
  }
}
