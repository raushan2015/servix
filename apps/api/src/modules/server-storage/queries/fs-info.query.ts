// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FsInfo } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/storage/fs?device= — size, use and inodes of a filesystem. */
@Injectable()
export class FsInfoQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(device: string): Promise<FsInfo> {
    return this.agent.get<FsInfo>(`/v1/storage/fs?device=${encodeURIComponent(device)}`);
  }
}
