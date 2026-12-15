// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SftpSettings } from '@servix/types';
import type { sftpSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/sftp — SFTP on/off, chroot, write access and session limit for SFTP-only users. */
@Injectable()
export class SetSftpCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sftpSettingsSchema>): Promise<SftpSettings> {
    return this.host.run<SftpSettings>('ssh.sftp', 'sftp', 'Changed SFTP settings', '/v1/ssh/sftp', input, 90_000);
  }
}
