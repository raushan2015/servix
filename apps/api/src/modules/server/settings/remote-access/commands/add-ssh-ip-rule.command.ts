// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { sshIpRuleSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/ip-rules — allow or block an address range for SSH. */
@Injectable()
export class AddSshIpRuleCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sshIpRuleSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('ssh.ip.add', input.address, `${input.list === 'allowed' ? 'Allowed' : 'Blocked'} ${input.address} for SSH`, '/v1/ssh/ip-rules', input, 90_000);
  }
}
