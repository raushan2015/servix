// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbUser } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb/users — Samba users with the shares they can open. */
@Injectable()
export class ListSmbUsersQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<SmbUser[]> {
    return this.agent.get<SmbUser[]>('/v1/smb/users', 30_000);
  }
}
