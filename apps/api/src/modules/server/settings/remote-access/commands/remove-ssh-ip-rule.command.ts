// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { sshIpRuleRemoveSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/ip-rules/remove — remove an allowed/blocked address. */
@Injectable()
export class RemoveSshIpRuleCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sshIpRuleRemoveSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('ssh.ip.remove', input.address, `Removed ${input.address} from the SSH ${input.list} list`, '/v1/ssh/ip-rules/remove', input, 90_000);
  }
}
