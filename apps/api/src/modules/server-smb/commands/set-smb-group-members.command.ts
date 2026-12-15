// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { smbGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/groups/members — replace the members of a group. */
@Injectable()
export class SetSmbGroupMembersCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbGroupSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('smb.group.members', input.name, `Updated members of SMB group ${input.name}`, '/v1/smb/groups/members', input, 60_000);
  }
}
