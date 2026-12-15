// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbAccessSummary } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb/shares/:name/access — users/groups per access level. */
@Injectable()
export class SmbShareAccessQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string): Promise<SmbAccessSummary[]> {
    return this.agent.get<SmbAccessSummary[]>(`/v1/smb/share/access?name=${encodeURIComponent(name)}`, 30_000);
  }
}
