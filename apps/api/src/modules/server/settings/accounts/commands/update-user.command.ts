// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostUser } from '@servix/types';
import type { updateUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/users/update — full name, shell, groups, sudo. */
@Injectable()
export class UpdateUserCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof updateUserSchema>): Promise<HostUser> {
    return this.host.run<HostUser>('account.user.update', input.name, `Changed user ${input.name}: ${Object.keys(input).filter((k) => k !== 'name').join(', ')}`, '/v1/accounts/users/update', input, 60_000);
  }
}
