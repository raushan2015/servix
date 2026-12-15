// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbStorage } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb/shares/:name/storage — size of the share and of its filesystem. */
@Injectable()
export class SmbShareStorageQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string): Promise<SmbStorage> {
    return this.agent.get<SmbStorage>(`/v1/smb/share/storage?name=${encodeURIComponent(name)}`, 30_000);
  }
}
