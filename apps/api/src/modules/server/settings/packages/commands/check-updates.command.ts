// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SystemUpdates } from '@servix/types';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/updates/check — refresh the package index and count updates. */
@Injectable()
export class CheckUpdatesCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<SystemUpdates> {
    return this.host.run<SystemUpdates>('updates.check', 'packages', 'Checked for updates', '/v1/updates/check', {}, 660_000);
  }
}
