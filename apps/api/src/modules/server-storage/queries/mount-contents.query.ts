// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { MountContents } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/storage/contents?mountPoint=&path= — top-level entries of a mounted filesystem. */
@Injectable()
export class MountContentsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(mountPoint: string, path = ''): Promise<MountContents> {
    return this.agent.get<MountContents>(`/v1/storage/contents?mountPoint=${encodeURIComponent(mountPoint)}&path=${encodeURIComponent(path)}`, 30_000);
  }
}
