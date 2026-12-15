// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { userPasswordSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/users/password — set a new password. */
@Injectable()
export class ChangeUserPasswordCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof userPasswordSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('account.user.password', input.name, `Changed the password of ${input.name}`, '/v1/accounts/users/password', input, 30_000);
  }
}
