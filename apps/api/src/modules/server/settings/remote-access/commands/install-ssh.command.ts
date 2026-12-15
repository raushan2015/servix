// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/install — install the OpenSSH server (background task). */
@Injectable()
export class InstallSshCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<HostTask> {
    return this.host.run<HostTask>('ssh.install', 'openssh-server', 'Started installing the OpenSSH server', '/v1/ssh/install', {}, 60_000);
  }
}
