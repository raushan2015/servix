// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { smbUserCreateSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/users — new Samba user (login-less system account). */
@Injectable()
export class CreateSmbUserCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbUserCreateSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('smb.user.create', input.name, `Created SMB user ${input.name}`, '/v1/smb/users/create', input, 60_000);
  }
}
