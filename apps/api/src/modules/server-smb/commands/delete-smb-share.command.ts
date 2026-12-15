// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { smbShareNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/shares/delete — stop sharing a folder (its files stay). */
@Injectable()
export class DeleteSmbShareCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbShareNameSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('smb.share.delete', input.name, `Deleted SMB share ${input.name}`, '/v1/smb/shares/delete', input, 60_000);
  }
}
