// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { smbShareNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/shares/permissions — set folder permissions to match the share. */
@Injectable()
export class FixSmbSharePermissionsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbShareNameSchema>): Promise<{ result: string }> {
    return this.host.run<{ result: string }>('smb.share.permissions', input.name, `Set folder permissions of SMB share ${input.name}`, '/v1/smb/shares/permissions', input, 600_000);
  }
}
