// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { smbGroupNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/groups/delete — delete a group Servix created. */
@Injectable()
export class DeleteSmbGroupCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbGroupNameSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('smb.group.delete', input.name, `Deleted SMB group ${input.name}`, '/v1/smb/groups/delete', input, 60_000);
  }
}
