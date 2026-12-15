// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostOverview } from '@servix/types';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** POST /server/refresh — re-detect hardware and re-read SMART now. */
@Injectable()
export class RefreshMetricsCommand {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(): Promise<HostOverview> {
    const o = await this.agent.post<HostOverview>('/v1/refresh');
    this.bus.emit('server.metrics_refreshed', { orgId: currentOrgId(), actor: currentActor(), hostname: o.system.hostname });
    return o;
  }
}
