// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbShare } from '@servix/types';
import type { smbShareSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/shares — new share (folder created when missing). */
@Injectable()
export class CreateSmbShareCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbShareSchema>): Promise<SmbShare> {
    return this.host.run<SmbShare>('smb.share.create', input.name, `Created SMB share ${input.name} (${input.path})`, '/v1/smb/shares/create', input, 300_000);
  }
}
