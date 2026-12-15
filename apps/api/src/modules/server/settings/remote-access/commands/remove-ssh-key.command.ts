// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { sshKeyRemoveSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/keys/remove — remove an authorized key. */
@Injectable()
export class RemoveSshKeyCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sshKeyRemoveSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('ssh.key.remove', input.user, `Removed SSH key ${input.fingerprint} of ${input.user}`, '/v1/ssh/keys/remove', input, 30_000);
  }
}
