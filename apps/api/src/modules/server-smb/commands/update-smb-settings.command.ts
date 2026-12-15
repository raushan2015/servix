// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbGlobalSettings } from '@servix/types';
import type { smbSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/settings — server-wide Samba settings. */
@Injectable()
export class UpdateSmbSettingsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbSettingsSchema>): Promise<SmbGlobalSettings> {
    return this.host.run<SmbGlobalSettings>('smb.settings', input.workgroup, 'Updated Samba server settings', '/v1/smb/settings', input, 60_000);
  }
}
