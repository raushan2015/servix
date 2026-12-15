// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostGroup } from '@servix/types';
import type { groupMemberSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/groups/members — add a user to a group. */
@Injectable()
export class AddGroupMemberCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof groupMemberSchema>): Promise<HostGroup> {
    return this.host.run<HostGroup>('account.group.member.add', input.group, `Added ${input.user} to ${input.group}`, '/v1/accounts/groups/members', input, 30_000);
  }
}
