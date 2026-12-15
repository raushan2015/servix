// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/sudo/install — install sudo (background task). */
@Injectable()
export class InstallSudoCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<HostTask> {
    return this.host.run<HostTask>('account.sudo.install', 'sudo', 'Started installing sudo', '/v1/accounts/sudo/install', {}, 60_000);
  }
}
