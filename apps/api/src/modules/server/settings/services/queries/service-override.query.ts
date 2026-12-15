// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/services/override — the drop-in override (systemd). */
@Injectable()
export class ServiceOverrideQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string): Promise<{ path: string; text: string }> {
    return this.agent.get<{ path: string; text: string }>(`/v1/services/override?name=${encodeURIComponent(name)}`, 30_000);
  }
}
