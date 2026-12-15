// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/updates/upgrade — upgrade every package (runs in the background). */
@Injectable()
export class StartUpgradeCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<HostTask> {
    return this.host.run<HostTask>('updates.upgrade', 'packages', 'Started a full system upgrade', '/v1/updates/upgrade', {}, 60_000);
  }
}
