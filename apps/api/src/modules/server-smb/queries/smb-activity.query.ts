// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbActivity } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb/activity — file activity on audited shares. */
@Injectable()
export class SmbActivityQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(limit: number, share?: string): Promise<SmbActivity[]> {
    return this.agent.get<SmbActivity[]>(`/v1/smb/activity?limit=${limit}${share ? `&share=${encodeURIComponent(share)}` : ''}`, 30_000);
  }
}
