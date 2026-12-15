// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmTask } from '@servix/types';
import type { downloadIsoSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/isos/download — fetch an ISO into a pool in the background. */
@Injectable()
export class DownloadIsoCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof downloadIsoSchema>): Promise<VmTask> {
    return this.host.run<VmTask>(
      'vm.iso.download',
      input.template ?? input.url!,
      `Started ISO download (${input.template ?? input.url}) to ${input.pool}`,
      '/v1/vms/isos/download',
      input,
      60_000,
    );
  }
}
