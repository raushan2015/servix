// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { smbUserDeleteSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/users/delete — remove a Samba user. */
@Injectable()
export class DeleteSmbUserCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbUserDeleteSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('smb.user.delete', input.name, `Deleted SMB user ${input.name}`, '/v1/smb/users/delete', input, 60_000);
  }
}
