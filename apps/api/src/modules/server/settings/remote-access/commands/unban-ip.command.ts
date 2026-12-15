// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { unbanSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/fail2ban/unban — lift a Fail2ban ban. */
@Injectable()
export class UnbanIpCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof unbanSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('fail2ban.unban', input.ip, `Unbanned ${input.ip}`, '/v1/fail2ban/unban', input, 30_000);
  }
}
