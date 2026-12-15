// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostGroup } from '@servix/types';
import type { createGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/groups — create a group. */
@Injectable()
export class CreateGroupCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof createGroupSchema>): Promise<HostGroup> {
    return this.host.run<HostGroup>('account.group.create', input.name, `Created group ${input.name}`, '/v1/accounts/groups', input, 60_000);
  }
}
