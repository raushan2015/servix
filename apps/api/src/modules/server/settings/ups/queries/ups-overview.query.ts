// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { UpsOverviewData } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

@Injectable()
export class UpsOverviewQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(deviceId?: string, timeRange = '24h'): Promise<UpsOverviewData> {
    const q = `?timeRange=${encodeURIComponent(timeRange)}${deviceId ? `&deviceId=${encodeURIComponent(deviceId)}` : ''}`;
    return this.agent.get<UpsOverviewData>(`/v1/ups${q}`, 30_000);
  }
}
