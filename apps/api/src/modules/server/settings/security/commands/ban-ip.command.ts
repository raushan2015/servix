// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { banSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/fail2ban/ban — ban an address by hand. */
@Injectable()
export class BanIpCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof banSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('fail2ban.ban', input.ip, `Banned ${input.ip}`, '/v1/security/fail2ban/ban', input, 30_000);
  }
}
