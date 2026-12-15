// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/config-files/backups — pre-edit copies (<file>.servix-bak) the agent keeps. */
@Injectable()
export class ListConfigBackupsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<{ path: string; at: string; sizeBytes: number }[]> {
    return this.agent.get('/v1/config-files/backups');
  }
}
