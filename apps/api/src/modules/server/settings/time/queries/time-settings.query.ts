// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { TimeSettings } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/time — clock, time zone, NTP service, servers and sync state. */
@Injectable()
export class TimeSettingsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<TimeSettings> {
    return this.agent.get<TimeSettings>('/v1/time', 30_000);
  }
}
