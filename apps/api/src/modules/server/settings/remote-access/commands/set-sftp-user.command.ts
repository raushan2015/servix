// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SftpSettings } from '@servix/types';
import type { sftpUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/sftp/user — make a user SFTP-only, or give normal access back. */
@Injectable()
export class SetSftpUserCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof sftpUserSchema>): Promise<SftpSettings> {
    return this.host.run<SftpSettings>('ssh.sftp.user', input.user, `${input.on ? 'Limited' : 'Removed the SFTP-only limit for'} ${input.user}${input.on ? ' to SFTP' : ''}`, '/v1/ssh/sftp/user', input, 60_000);
  }
}
