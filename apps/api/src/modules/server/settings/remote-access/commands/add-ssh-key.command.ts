// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SshAuthorizedKey } from '@servix/types';
import type { sshKeySchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/keys — add an authorized public key for a user. */
@Injectable()
export class AddSshKeyCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sshKeySchema>): Promise<SshAuthorizedKey> {
    return this.host.run<SshAuthorizedKey>('ssh.key.add', input.user, `Added an SSH key for ${input.user}`, '/v1/ssh/keys', input, 30_000);
  }
}
