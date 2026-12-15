// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/system/shutdown — power the server off. */
@Injectable()
export class ShutdownServerCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<{ ok: true; inSeconds: number }> {
    return this.host.run<{ ok: true; inSeconds: number }>('system.shutdown', 'server', 'Shut down the server', '/v1/system/shutdown', {}, 30_000);
  }
}
