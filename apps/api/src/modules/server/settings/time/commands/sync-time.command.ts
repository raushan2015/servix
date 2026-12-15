// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/time/sync — synchronize the clock now. */
@Injectable()
export class SyncTimeCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('time.sync', 'ntp', 'Synchronized the clock', '/v1/time/sync', {}, 60_000);
  }
}
