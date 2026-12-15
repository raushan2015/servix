// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { smbGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/groups — new group for share access. */
@Injectable()
export class CreateSmbGroupCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbGroupSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('smb.group.create', input.name, `Created SMB group ${input.name}`, '/v1/smb/groups/create', input, 60_000);
  }
}
