// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { deleteUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/users/delete — delete an account. */
@Injectable()
export class DeleteUserCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof deleteUserSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('account.user.delete', input.name, `Deleted user ${input.name}${input.removeHome ? ' and its home folder' : ''}`, '/v1/accounts/users/delete', input, 150_000);
  }
}
