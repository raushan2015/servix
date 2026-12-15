// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/**
 * POST /settings/server/database/copies — copy the whole database of the panel now: the server agent runs
 * `servix backup` (pg_dump), and the copy stays on the server where only root reads it.
 */
@Injectable()
export class CopyDatabaseCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<HostTask> {
    return this.host.run<HostTask>('panel.backup', 'database', 'Started a copy of the panel\u2019s database', '/v1/panel-backup', {}, 30_000);
  }
}
