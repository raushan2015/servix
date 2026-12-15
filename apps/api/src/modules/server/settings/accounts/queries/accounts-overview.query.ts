// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { AccountsOverview } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/accounts — users, groups, sessions, sudo and login policy (never password hashes). */
@Injectable()
export class AccountsOverviewQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<AccountsOverview> {
    return this.agent.get<AccountsOverview>('/v1/accounts', 60_000);
  }
}
