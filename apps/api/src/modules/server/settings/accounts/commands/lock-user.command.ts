// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostUser } from '@servix/types';
import type { userLockSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/users/lock — disable or enable an account. */
@Injectable()
export class LockUserCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof userLockSchema>): Promise<HostUser> {
    return this.host.run<HostUser>('account.user.lock', input.name, `${input.locked ? 'Disabled' : 'Enabled'} user ${input.name}`, '/v1/accounts/users/lock', input, 30_000);
  }
}
