// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { groupNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/groups/delete — delete a group. */
@Injectable()
export class DeleteGroupCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof groupNameSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('account.group.delete', input.name, `Deleted group ${input.name}`, '/v1/accounts/groups/delete', input, 60_000);
  }
}
