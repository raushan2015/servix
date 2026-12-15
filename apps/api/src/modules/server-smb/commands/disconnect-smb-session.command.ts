// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { smbDisconnectSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/connections/disconnect — end a client session. */
@Injectable()
export class DisconnectSmbSessionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbDisconnectSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('smb.disconnect', String(input.pid), `Disconnected SMB session ${input.pid}`, '/v1/smb/connections/disconnect', input, 30_000);
  }
}
