// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb/logs — tail of the Samba daemon log. */
@Injectable()
export class SmbLogsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(tail: number): Promise<{ lines: string[] }> {
    return this.agent.get<{ lines: string[] }>(`/v1/smb/logs?tail=${tail}`, 30_000);
  }
}
