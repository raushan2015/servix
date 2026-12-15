// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/updates/install — install security updates (background task). */
@Injectable()
export class InstallSecurityUpdatesCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<HostTask> {
    return this.host.run<HostTask>('updates.security', 'packages', 'Started installing security updates', '/v1/security/updates/install', {}, 60_000);
  }
}
