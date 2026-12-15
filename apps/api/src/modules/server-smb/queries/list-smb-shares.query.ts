// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbShare } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb/shares — shares with live connection counts. */
@Injectable()
export class ListSmbSharesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<SmbShare[]> {
    return this.agent.get<SmbShare[]>('/v1/smb/shares', 30_000);
  }
}
