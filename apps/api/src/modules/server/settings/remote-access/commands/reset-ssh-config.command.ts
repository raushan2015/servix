// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/reset — put sshd_config back as it was before Servix changed it. */
@Injectable()
export class ResetSshConfigCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('ssh.reset', 'sshd_config', 'Reset sshd_config to its original version', '/v1/ssh/reset', {}, 90_000);
  }
}
