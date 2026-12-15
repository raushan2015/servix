// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { smbUserUpdateSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/users/update — password, enabled state or groups. */
@Injectable()
export class UpdateSmbUserCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbUserUpdateSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('smb.user.update', input.name, `Updated SMB user ${input.name}${input.password ? ' (password changed)' : ''}`, '/v1/smb/users/update', input, 60_000);
  }
}
