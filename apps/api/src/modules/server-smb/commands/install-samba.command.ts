// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbService } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/install — install Samba with the host package manager and start it. */
@Injectable()
export class InstallSambaCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<SmbService> {
    return this.host.run<SmbService>('smb.install', 'samba', 'Installed Samba', '/v1/smb/install', {}, 900_000);
  }
}
