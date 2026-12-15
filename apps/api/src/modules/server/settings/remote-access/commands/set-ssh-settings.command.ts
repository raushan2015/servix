// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SshConfig } from '@servix/types';
import type { sshSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/settings — port, listen address and authentication settings. */
@Injectable()
export class SetSshSettingsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sshSettingsSchema>): Promise<SshConfig | null> {
    return this.host.run<SshConfig | null>('ssh.settings', 'sshd_config', `Changed SSH settings: ${Object.keys(input).join(', ')}`, '/v1/ssh/settings', input, 90_000);
  }
}
