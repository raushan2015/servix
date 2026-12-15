// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import type { networkDriveTypeSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/network-drives/install — install the NFS or SMB client (background task). */
@Injectable()
export class InstallNetworkDriveToolsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof networkDriveTypeSchema>): Promise<HostTask> {
    return this.host.run<HostTask>('storage.network-drive.install', input.type, `Started installing the ${input.type === 'nfs' ? 'NFS' : 'SMB'} client`, '/v1/storage/network-drives/install', input, 60_000);
  }
}
