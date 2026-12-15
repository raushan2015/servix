// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { RemoteAccessOverview } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/remote-access — SSH service, settings, keys, sessions, users, SFTP, IP rules and Fail2ban. */
@Injectable()
export class RemoteAccessOverviewQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<RemoteAccessOverview> {
    return this.agent.get<RemoteAccessOverview>('/v1/ssh', 60_000);
  }
}
