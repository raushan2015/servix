// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbShare } from '@servix/types';
import type { smbShareEnableSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/shares/enable — enable or disable a share. */
@Injectable()
export class SetSmbShareEnabledCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbShareEnableSchema>): Promise<SmbShare> {
    return this.host.run<SmbShare>('smb.share.enable', input.name, `${input.enabled ? 'Enabled' : 'Disabled'} SMB share ${input.name}`, '/v1/smb/shares/enable', input, 60_000);
  }
}
