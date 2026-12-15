// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { DatabaseCopies } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /settings/server/database/copies — the whole copies of the panel's database on the server, newest first. */
@Injectable()
export class ListDatabaseCopiesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<DatabaseCopies> {
    return this.agent.get<DatabaseCopies>('/v1/panel-backup', 30_000);
  }
}
