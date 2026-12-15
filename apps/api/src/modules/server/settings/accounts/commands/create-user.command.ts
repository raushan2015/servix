// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostUser } from '@servix/types';
import type { createUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/users — create a local account. */
@Injectable()
export class CreateUserCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof createUserSchema>): Promise<HostUser> {
    return this.host.run<HostUser>('account.user.create', input.name, `Created user ${input.name}${input.sudo ? ' with sudo' : ''}`, '/v1/accounts/users', input, 120_000);
  }
}
