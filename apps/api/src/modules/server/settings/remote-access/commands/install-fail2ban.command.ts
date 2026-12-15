// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/fail2ban/install — install Fail2ban (background task). */
@Injectable()
export class InstallFail2banCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<HostTask> {
    return this.host.run<HostTask>('fail2ban.install', 'fail2ban', 'Started installing Fail2ban', '/v1/fail2ban/install', {}, 60_000);
  }
}
