// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbGlobalSettings } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/smb/settings — server-wide Samba settings. */
@Injectable()
export class SmbSettingsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<SmbGlobalSettings> {
    return this.agent.get<SmbGlobalSettings>('/v1/smb/settings');
  }
}
