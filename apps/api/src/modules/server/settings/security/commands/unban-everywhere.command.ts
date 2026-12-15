// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ipOnlySchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/fail2ban/unban — lift a ban in every jail. */
@Injectable()
export class UnbanEverywhereCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof ipOnlySchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('fail2ban.unban', input.ip, `Unbanned ${input.ip}`, '/v1/security/fail2ban/unban', input, 30_000);
  }
}
