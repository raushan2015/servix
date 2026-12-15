// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Fail2banStatus } from '@servix/types';
import type { fail2banSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/fail2ban — Fail2ban sshd jail on/off and its limits. */
@Injectable()
export class SetFail2banCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof fail2banSchema>): Promise<Fail2banStatus> {
    return this.host.run<Fail2banStatus>('fail2ban.sshd', 'sshd', 'Changed Fail2ban SSH protection', '/v1/fail2ban', input, 90_000);
  }
}
