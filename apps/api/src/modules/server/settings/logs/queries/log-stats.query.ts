// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { LogStats } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/logs/stats — entries per level and per hour over the last day. */
@Injectable()
export class LogStatsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<LogStats> {
    return this.agent.get<LogStats>('/v1/logs/stats', 180_000);
  }
}
