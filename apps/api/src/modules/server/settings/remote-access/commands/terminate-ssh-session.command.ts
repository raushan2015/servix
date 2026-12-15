// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { sshSessionSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/sessions/terminate — end an SSH session. */
@Injectable()
export class TerminateSshSessionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sshSessionSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('ssh.session.terminate', String(input.pid), `Terminated SSH session ${input.pid}`, '/v1/ssh/sessions/terminate', input, 30_000);
  }
}
