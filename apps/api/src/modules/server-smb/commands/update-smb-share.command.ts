// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbShare } from '@servix/types';
import type { smbShareSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/shares/update — change a share (and optionally rename it). */
@Injectable()
export class UpdateSmbShareCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbShareSchema>): Promise<SmbShare> {
    return this.host.run<SmbShare>('smb.share.update', input.name, input.newName && input.newName !== input.name ? `Renamed SMB share ${input.name} to ${input.newName}` : `Updated SMB share ${input.name}`, '/v1/smb/shares/update', input, 300_000);
  }
}
