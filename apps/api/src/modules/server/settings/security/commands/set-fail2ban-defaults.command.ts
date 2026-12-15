// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { fail2banDefaultsSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/fail2ban/defaults — ban time, find time, retries and never-ban list for every jail. */
@Injectable()
export class SetFail2banDefaultsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof fail2banDefaultsSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('fail2ban.defaults', 'fail2ban', 'Changed the Fail2ban defaults', '/v1/security/fail2ban/defaults', input, 90_000);
  }
}
