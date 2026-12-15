// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb/config — the current smb.conf (Export Config). */
@Injectable()
export class ExportSmbConfigQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<{ text: string }> {
    return this.agent.get<{ text: string }>('/v1/smb/config');
  }
}
