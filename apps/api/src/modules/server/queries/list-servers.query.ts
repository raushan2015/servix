// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostOverview, ServerSummary } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/**
 * GET /server/servers — the server picker. One host agent per installation
 * today; the list shape leaves room for more hosts later.
 */
@Injectable()
export class ListServersQuery {
  constructor(private readonly agent: HostAgentClient) {}

  async run(): Promise<ServerSummary[]> {
    if (!this.agent.configured) return [];
    try {
      const o = await this.agent.get<HostOverview>('/v1/overview', 5_000);
      const s = o.system;
      return [{ id: 'local', name: s.hostname, address: [s.domain ? `${s.hostname}.${s.domain}` : null, s.primaryIp].filter(Boolean).join(' · '), online: true }];
    } catch {
      return [{ id: 'local', name: 'This server', address: 'host agent not responding', online: false }];
    }
  }
}
