// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/services/daemon-reload — systemctl daemon-reload. */
@Injectable()
export class DaemonReloadCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('service.daemon-reload', 'systemd', 'Reloaded systemd unit files', '/v1/services/daemon-reload', {}, 90_000);
  }
}
