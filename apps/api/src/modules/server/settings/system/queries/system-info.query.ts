// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SystemInfo } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/system — hostname, OS, kernel, boot, hardware type and pending updates. */
@Injectable()
export class SystemInfoQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<SystemInfo> {
    return this.agent.get<SystemInfo>('/v1/system', 60_000);
  }
}
