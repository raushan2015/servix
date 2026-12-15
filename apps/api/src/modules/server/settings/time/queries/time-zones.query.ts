// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/time/zones — time zones this server has zone files for. */
@Injectable()
export class TimeZonesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<string[]> {
    return this.agent.get<string[]>('/v1/time/zones', 30_000);
  }
}
