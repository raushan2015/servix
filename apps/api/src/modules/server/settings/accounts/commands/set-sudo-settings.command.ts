// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SudoSettings } from '@servix/types';
import type { sudoSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/sudo — sudo password prompt, timeout and log file. */
@Injectable()
export class SetSudoSettingsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sudoSettingsSchema>): Promise<SudoSettings> {
    return this.host.run<SudoSettings>('account.sudo', 'sudoers', 'Changed sudo settings', '/v1/accounts/sudo', input, 30_000);
  }
}
