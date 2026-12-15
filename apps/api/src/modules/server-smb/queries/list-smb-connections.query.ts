// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbConnection } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb/connections — live client sessions. */
@Injectable()
export class ListSmbConnectionsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<SmbConnection[]> {
    return this.agent.get<SmbConnection[]>('/v1/smb/connections', 20_000);
  }
}
