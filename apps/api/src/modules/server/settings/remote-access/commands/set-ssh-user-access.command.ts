// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { sshUserAccessSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/users/access — allow or deny SSH logins for a user. */
@Injectable()
export class SetSshUserAccessCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sshUserAccessSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('ssh.user.access', input.user, `${input.allow ? 'Allowed' : 'Denied'} SSH logins for ${input.user}`, '/v1/ssh/users/access', input, 90_000);
  }
}
