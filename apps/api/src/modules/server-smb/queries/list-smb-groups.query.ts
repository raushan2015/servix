// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbGroup } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb/groups — groups used for share access. */
@Injectable()
export class ListSmbGroupsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<SmbGroup[]> {
    return this.agent.get<SmbGroup[]>('/v1/smb/groups', 30_000);
  }
}
