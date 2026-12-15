// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SshServiceStatus } from '@servix/types';
import type { sshServiceSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/service — start, stop, restart, enable or disable the SSH server. */
@Injectable()
export class SshServiceCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sshServiceSchema>): Promise<SshServiceStatus> {
    return this.host.run<SshServiceStatus>('ssh.service', input.action, `SSH service: ${input.action}`, '/v1/ssh/service', input, 90_000);
  }
}
